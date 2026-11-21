import { type Context, context, type Span, trace } from "@opentelemetry/api";

import { config } from "./config";
import { appDb } from "./db";
import { type EmailState, STATE_RANK, TERMINAL } from "./db/schema";
import { EmailDelivery } from "./email-delivery";
import {
  emailEventKey,
  keyedStatusChannel,
  listenEmailEvent,
} from "./email-events-bus";
import { logFailure } from "./failure";
import { Logger } from "./log";
import { tracer, withOperationSpan } from "./otel";
import type { VerificationState } from "./schemas";
import { stampInteractiveSpan } from "./trace-sampling";

/** Jitters reconciliation by +/-25% so stream cohorts do not poll snapshots
 * in lockstep. */
export const reconcileDelayMs = (intervalMs: number): number =>
  Math.round(intervalMs * (0.75 + Math.random() / 2));

type Snapshot = {
  state: EmailState | "idle";
  verificationState: VerificationState;
  address?: string;
  resendInSeconds?: number;
};

type Subscription = { unlisten: () => Promise<void> };
type CloseReason =
  | "client_abort"
  | "terminal"
  | "idle"
  | "hydration_error"
  | "stream_write_error";

/** Coordinates PubSub, snapshot hydration, forward-only delivery, and cleanup. */
class SessionEmailStream {
  private last = -1;
  private closed = false;
  private tracked: string | null = null;
  private pending: { emailId: string; state: EmailState }[] = [];
  private verificationState: VerificationState = "idle";
  private readonly sessionKey: string;
  private subscription: Subscription | null = null;
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private reconcileTimer: ReturnType<typeof setTimeout> | null = null;
  private reconciling = false;
  private readonly encoder = new TextEncoder();
  private readonly span: Span;
  private readonly spanContext: Context;

  constructor(
    private readonly sessionId: string,
    private readonly controller: ReadableStreamDefaultController,
    private readonly signal: AbortSignal,
    private readonly onClose: () => void,
  ) {
    this.sessionKey = emailEventKey(sessionId);
    this.span = tracer.startSpan(
      "email.stream",
      undefined,
      trace.deleteSpan(context.active()),
    );
    // The distinct root name lets the collector exclude deliberate SSE lifetime.
    stampInteractiveSpan(
      this.span,
      sessionId,
      config.TELEMETRY_TRACE_DOMAIN_PREFIX,
    );
    this.spanContext = trace.setSpan(context.active(), this.span);
  }

  /** Subscribes before hydration so a transition during the snapshot is buffered;
   * slow reconciliation covers notifications lost while PubSub reconnects. */
  async start(): Promise<void> {
    if (this.signal.aborted) {
      this.close();
      return;
    }
    this.signal.addEventListener("abort", this.onAbort, { once: true });
    this.subscription = await listenEmailEvent(
      keyedStatusChannel(this.sessionKey),
      this.onNotify,
      this.sessionKey,
    );
    if (this.closed) {
      void this.subscription.unlisten();
      return;
    }
    // SSE pings keep intermediaries from treating idle streams as dead.
    this.heartbeat = setInterval(() => this.enqueue(": ping\n\n"), 25_000);

    let snapshot: Awaited<ReturnType<typeof EmailDelivery.latestForSession>>;
    try {
      snapshot = await withOperationSpan(
        "email.stream.initial_snapshot",
        async () => {
          const activeSpan = trace.getActiveSpan();
          if (activeSpan) {
            stampInteractiveSpan(
              activeSpan,
              this.sessionId,
              config.TELEMETRY_TRACE_DOMAIN_PREFIX,
            );
          }
          const result = await EmailDelivery.latestForSession(
            appDb,
            this.sessionId,
          );
          trace.getActiveSpan()?.setAttributes({
            "email.stream.outcome": result ? "success" : "empty",
            ...(result ? { "email.id": result.id } : {}),
          });
          return result;
        },
        this.spanContext,
      );
    } catch (err) {
      logFailure(err);
      this.close("hydration_error");
      return;
    }
    if (!snapshot) {
      this.write({
        state: "idle",
        verificationState: "idle",
        resendInSeconds: 0,
      });
      this.close("idle");
      return;
    }
    this.tracked = snapshot.id;
    this.span.setAttribute("email.id", snapshot.id);
    const before = this.last;
    this.push(
      snapshot.state,
      snapshot.verificationState,
      snapshot.address,
      snapshot.resendInSeconds,
    );
    if (this.last !== before) {
      Logger.event("email.stream.push", {
        state: snapshot.state,
        via: "hydrate",
      });
    }
    const pending = this.pending;
    this.pending = [];
    for (const notification of pending) {
      if (notification.emailId === this.tracked) {
        const before = this.last;
        this.push(notification.state);
        if (this.last !== before) {
          Logger.event("email.stream.push", {
            state: notification.state,
            via: "pending",
          });
        }
      }
    }
    if (!this.closed) {
      this.scheduleReconcile();
    }
  }

  private scheduleReconcile(): void {
    if (this.closed) {
      return;
    }
    this.reconcileTimer = setTimeout(
      this.reconcile,
      reconcileDelayMs(config.EMAIL_EVENTS_RECONCILE_INTERVAL_MS),
    );
  }

  private readonly reconcile = async (): Promise<void> => {
    this.reconcileTimer = null;
    if (this.closed || this.tracked === null || this.reconciling) {
      return;
    }
    this.reconciling = true;
    const tracked = this.tracked;
    try {
      await withOperationSpan(
        "email.stream.reconcile",
        async () => {
          const snapshot = await EmailDelivery.latestForSession(
            appDb,
            this.sessionId,
          );
          trace.getActiveSpan()?.setAttributes({
            "email.id": tracked,
            "email.stream.outcome":
              snapshot?.id === tracked ? "success" : "not_current",
          });
          if (snapshot?.id === tracked) {
            const before = this.last;
            this.push(
              snapshot.state,
              snapshot.verificationState,
              snapshot.address,
              snapshot.resendInSeconds,
            );
            if (this.last !== before) {
              Logger.event("email.stream.push", {
                state: snapshot.state,
                via: "reconcile",
              });
            }
          }
        },
        this.spanContext,
      );
    } catch (err) {
      logFailure(err);
    } finally {
      this.reconciling = false;
      this.scheduleReconcile();
    }
  };

  private enqueue(chunk: string): void {
    if (this.closed) {
      return;
    }
    try {
      this.controller.enqueue(this.encoder.encode(chunk));
    } catch {
      this.close("stream_write_error");
    }
  }

  private write(snapshot: Snapshot): void {
    this.enqueue(`data: ${JSON.stringify(snapshot)}\n\n`);
  }

  /** Emits only forward rank transitions and closes on terminal delivery states. */
  private push(
    state: EmailState,
    verificationState = this.verificationState,
    address?: string,
    resendInSeconds?: number,
  ): void {
    if (this.closed || STATE_RANK[state] <= this.last) {
      return;
    }
    this.last = STATE_RANK[state];
    this.verificationState = verificationState;
    this.write({ state, verificationState, address, resendInSeconds });
    if (TERMINAL.has(state)) {
      this.close("terminal");
    }
  }

  /** Filters by session and tracked send; malformed JSON never reaches the stream. */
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
        Logger.event("email.stream.notify.foreign", {});
        return;
      }
      if (this.tracked === null) {
        this.pending.push({
          emailId: notification.emailId,
          state: notification.state,
        });
        return;
      }
      if (notification.emailId !== this.tracked) {
        Logger.event("email.stream.notify.skipped", {
          state: notification.state,
        });
        return;
      }
      const before = this.last;
      this.push(notification.state);
      if (this.last !== before) {
        Logger.event("email.stream.push", {
          state: notification.state,
          via: "notify",
        });
      } else {
        Logger.event("email.stream.push.suppressed", {
          state: notification.state,
        });
      }
    } catch {}
  };

  private readonly onAbort = (): void => this.close("client_abort");

  /** Makes cleanup idempotent across terminal delivery, abort, and hydration errors. */
  readonly close = (reason: CloseReason = "client_abort"): void => {
    if (this.closed) {
      return;
    }
    this.closed = true;
    this.span.setAttribute("email.stream.close_reason", reason);
    if (this.heartbeat) {
      clearInterval(this.heartbeat);
    }
    if (this.reconcileTimer) {
      clearTimeout(this.reconcileTimer);
    }
    this.signal.removeEventListener("abort", this.onAbort);
    try {
      this.controller.close();
    } catch {}
    void this.subscription?.unlisten();
    this.span.end();
    this.onClose();
  };
}

const activeSessionStreams = new Map<string, number>();
const MAX_SESSION_STREAMS = 3;

/** Creates a session-scoped SSE stream for the latest verification send.
 * Snapshots restore delivery, terminal verification, and address state.
 * @returns null when the session already has three active streams. */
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
