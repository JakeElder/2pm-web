import { db } from "./db";
import { type EmailState, STATE_RANK, TERMINAL } from "./db/schema";
import { EMAIL_STATUS_CHANNEL, EmailDelivery } from "./email-delivery";
import { emailEventKey, listenEmailEvent } from "./email-events-bus";
import { logFailure } from "./failure";
import type { VerificationState } from "./schemas";

type Snapshot = {
  state: EmailState | "idle";
  verificationState: VerificationState;
  address?: string;
};

type Subscription = { unlisten: () => Promise<void> };

/**
 * Coordinates PubSub, snapshot hydration, forward-only delivery, and cleanup.
 */
class SessionEmailStream {
  private last = -1;
  private closed = false;
  private tracked: string | null = null;
  private pending: { emailId: string; state: EmailState }[] = [];
  private verificationState: VerificationState = "idle";
  private readonly sessionKey: string;
  private subscription: Subscription | null = null;
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private reconcileTimer: ReturnType<typeof setInterval> | null = null;
  private reconciling = false;
  private readonly encoder = new TextEncoder();

  constructor(
    private readonly sessionId: string,
    private readonly controller: ReadableStreamDefaultController,
    private readonly signal: AbortSignal,
    private readonly onClose: () => void,
  ) {
    this.sessionKey = emailEventKey(sessionId);
  }

  /**
   * Subscribes before hydration so a transition during the snapshot is not lost.
   */
  async start(): Promise<void> {
    if (this.signal.aborted) {
      this.close();
      return;
    }
    this.signal.addEventListener("abort", this.close, { once: true });
    this.subscription = await listenEmailEvent(
      EMAIL_STATUS_CHANNEL,
      this.onNotify,
      this.sessionKey,
    );
    if (this.closed) {
      void this.subscription.unlisten();
      return;
    }
    this.heartbeat = setInterval(() => this.enqueue(": ping\n\n"), 25_000);

    let snapshot: Awaited<ReturnType<typeof EmailDelivery.latestForSession>>;
    try {
      snapshot = await EmailDelivery.latestForSession(db, this.sessionId);
    } catch (err) {
      logFailure(err);
      this.close();
      return;
    }
    if (!snapshot) {
      this.write({ state: "idle", verificationState: "idle" });
      this.close();
      return;
    }
    this.tracked = snapshot.id;
    this.push(snapshot.state, snapshot.verificationState, snapshot.address);
    const pending = this.pending;
    this.pending = [];
    for (const notification of pending) {
      if (notification.emailId === this.tracked) {
        this.push(notification.state);
      }
    }
    if (!this.closed) {
      this.reconcileTimer = setInterval(this.reconcile, 5_000);
    }
  }

  private readonly reconcile = async (): Promise<void> => {
    if (this.closed || this.tracked === null || this.reconciling) {
      return;
    }
    this.reconciling = true;
    const tracked = this.tracked;
    try {
      const snapshot = await EmailDelivery.latestForSession(db, this.sessionId);
      if (snapshot?.id === tracked) {
        this.push(snapshot.state, snapshot.verificationState, snapshot.address);
      }
    } catch (err) {
      logFailure(err);
    } finally {
      this.reconciling = false;
    }
  };

  private enqueue(chunk: string): void {
    if (this.closed) {
      return;
    }
    try {
      this.controller.enqueue(this.encoder.encode(chunk));
    } catch {
      this.close();
    }
  }

  private write(snapshot: Snapshot): void {
    this.enqueue(`data: ${JSON.stringify(snapshot)}\n\n`);
  }

  /**
   * Emits only forward rank transitions; sent and failed close the stream.
   */
  private push(
    state: EmailState,
    verificationState = this.verificationState,
    address?: string,
  ): void {
    if (this.closed || STATE_RANK[state] <= this.last) {
      return;
    }
    this.last = STATE_RANK[state];
    this.verificationState = verificationState;
    this.write({ state, verificationState, address });
    if (TERMINAL.has(state)) {
      this.close();
    }
  }

  /**
   * Filters by session and tracked send; malformed payloads never reach the stream.
   */
  private readonly onNotify = (payload: string): void => {
    if (this.closed) {
      return;
    }
    try {
      const notification = JSON.parse(payload) as {
        sessionKey: string;
        emailId: string;
        state: EmailState;
      };
      if (notification.sessionKey !== this.sessionKey) {
        return;
      }
      if (this.tracked === null) {
        this.pending.push({
          emailId: notification.emailId,
          state: notification.state,
        });
      } else if (notification.emailId === this.tracked) {
        this.push(notification.state);
      }
    } catch {}
  };

  /**
   * Makes cleanup idempotent across terminal delivery, abort, and snapshot errors.
   */
  readonly close = (): void => {
    if (this.closed) {
      return;
    }
    this.closed = true;
    if (this.heartbeat) {
      clearInterval(this.heartbeat);
    }
    if (this.reconcileTimer) {
      clearInterval(this.reconcileTimer);
    }
    this.signal.removeEventListener("abort", this.close);
    try {
      this.controller.close();
    } catch {}
    void this.subscription?.unlisten();
    this.onClose();
  };
}

const activeSessionStreams = new Map<string, number>();
const MAX_SESSION_STREAMS = 3;

/**
 * Creates a session-scoped SSE stream for the latest verification send.
 * Snapshots restore delivery, verification, and address state after a reload.
 */
export const createEmailEventStream = (
  sessionId: string,
  signal: AbortSignal,
): ReadableStream | null => {
  const active = activeSessionStreams.get(sessionId) ?? 0;
  if (active >= MAX_SESSION_STREAMS) {
    return null;
  }
  activeSessionStreams.set(sessionId, active + 1);
  let events: SessionEmailStream | undefined;
  const onClose = () => {
    const remaining = (activeSessionStreams.get(sessionId) ?? 1) - 1;
    if (remaining === 0) {
      activeSessionStreams.delete(sessionId);
    } else {
      activeSessionStreams.set(sessionId, remaining);
    }
  };
  return new ReadableStream({
    start(controller) {
      events = new SessionEmailStream(sessionId, controller, signal, onClose);
      return events.start();
    },
    cancel() {
      events?.close();
    },
  });
};
