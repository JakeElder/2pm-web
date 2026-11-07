import { db, listen } from "./db";
import { type EmailState, STATE_RANK, TERMINAL } from "./db/schema";
import { EMAIL_STATUS_CHANNEL, EmailDelivery } from "./email-delivery";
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
  private verificationState: VerificationState = "idle";
  private subscription: Subscription | null = null;
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private readonly encoder = new TextEncoder();

  constructor(
    private readonly sessionId: string,
    private readonly controller: ReadableStreamDefaultController,
    private readonly signal: AbortSignal,
  ) {}

  /**
   * Starts LISTEN before hydration so a transition during the snapshot is not lost.
   */
  async start(): Promise<void> {
    if (this.signal.aborted) {
      this.close();
      return;
    }
    this.signal.addEventListener("abort", this.close, { once: true });
    this.subscription = await listen(
      EMAIL_STATUS_CHANNEL,
      this.onNotify,
      this.sessionId,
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
  }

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
        sessionId: string;
        emailId: string;
        state: EmailState;
      };
      if (
        notification.sessionId === this.sessionId &&
        notification.emailId === this.tracked
      ) {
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
    this.signal.removeEventListener("abort", this.close);
    try {
      this.controller.close();
    } catch {}
    void this.subscription?.unlisten();
  };
}

/**
 * Creates a session-scoped SSE stream for the latest verification send.
 * Snapshots restore delivery, verification, and address state after a reload.
 */
export const createEmailEventStream = (
  sessionId: string,
  signal: AbortSignal,
): ReadableStream => {
  let events: SessionEmailStream | undefined;
  return new ReadableStream({
    start(controller) {
      events = new SessionEmailStream(sessionId, controller, signal);
      return events.start();
    },
    cancel() {
      events?.close();
    },
  });
};
