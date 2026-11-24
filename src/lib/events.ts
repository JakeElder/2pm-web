import type { AppErrorContext } from "./errors";

export type RateLimitOperation =
  "api.rx-claims" | "email-addresses.request-code" | "hearts.click";
// Cap guards challenge-worthy operations; hearts remains rate-limit-only.
export type CapOperation =
  "api.rx-claims" | "api.stream-slot" | "email-addresses.request-code";
export type AbuseProtectionOperation = RateLimitOperation | CapOperation;

type AbuseProtectionEvaluation = {
  operation: AbuseProtectionOperation;
  provider: "cap" | "valkey";
  outcome: "allowed" | "dry_run";
  rateLimit?: { max: number; remaining: number; reset: number };
};

type AbuseProtectionFailure = FailurePayload & {
  operation: AbuseProtectionOperation;
  provider: "cap" | "valkey";
  outcome: "failed_closed" | "failed_open";
};

type EventDefinition = {
  level: "debug" | "info" | "warn" | "error";
  message: string;
  payload: object;
};

type FailurePayload = {
  err: string;
  code?: string;
  operation?: string;
} & Partial<AppErrorContext>;

/** Low-cardinality domain.entity.action-or-outcome events with fixed severity and exact payloads.
 * Payloads exclude addresses, contents, tokens, and credentials; correlate through the database.
 * New names and payload fields need PII review. */
export const EVENTS = {
  /** Accepted verification sends expose only emailId as the correlation handle. */
  "email.submission.accepted": {
    level: "info",
    message: "email submitted",
    payload: {} as { emailId: string },
  },
  /** Rejection occurs before address or email work. */
  "email.submission.rejected": {
    level: "info",
    message: "email submission rejected",
    payload: {} as {
      reason: "cap_invalid" | "rate_limited";
    },
  },
  /** Routine provider diagnostics have independent verbosity. */
  "abuse.protection.evaluated": {
    level: "debug",
    message: "abuse protection evaluated",
    payload: {} as AbuseProtectionEvaluation,
  },
  /** Failed-open warns; the dedicated logger escalates failed-closed. */
  "abuse.protection.failed": {
    level: "warn",
    message: "abuse protection evaluation failed",
    payload: {} as AbuseProtectionFailure,
  },
  /** Error context excludes request payloads. */
  "email.submission.failed": {
    level: "error",
    message: "email submission failed",
    payload: {} as FailurePayload,
  },
  "runtime.config.initialized": {
    level: "info",
    message: "runtime config initialized",
    payload: {} as { values: Record<string, unknown> },
  },
  "runtime.config.changed": {
    level: "info",
    message: "runtime config changed",
    payload: {} as { diff: string },
  },
  /** Unexpected request details stay out of the client response. */
  "server.request.failed": {
    level: "error",
    message: "request failed",
    payload: {} as FailurePayload,
  },
  /** A background pool client failed; the pool remains available. */
  "database.pool.failed": {
    level: "error",
    message: "database pool client failed",
    payload: {} as { pool: "application"; err: string },
  },
  /** Pending counter deltas remain queued for retry. */
  "counter.flush.failed": {
    level: "error",
    message: "counter flush failed",
    payload: {} as { err: string; batch: number },
  },
  /** The next scheduled mirror run replaces the stale values. */
  "counter.mirror.failed": {
    level: "error",
    message: "counter mirror failed",
    payload: {} as { operation: string; err: string },
  },
  /** Valkey failed, so the potentially stale database mirror is served. */
  "hearts.valkey.fallback": {
    level: "warn",
    message: "hearts total served from the db mirror",
    payload: {} as { operation: string; err: string },
  },
  /** The dedicated LISTEN connection failed or could not be established. */
  "database.listener.failed": {
    level: "error",
    message: "database listener failed",
    payload: {} as { err: string },
  },
  "database.listener.reconnected": {
    level: "info",
    message: "database listener reconnected",
    payload: {} as Record<string, never>,
  },
  /** The owning component keeps retrying its Valkey connection. */
  "valkey.client.failed": {
    level: "error",
    message: "valkey client failed",
    payload: {} as { err: string },
  },
  /** Publication or subscription failed after retries. */
  "email.events.bus.failed": {
    level: "error",
    message: "email events bus failed",
    payload: {} as { err: string },
  },
  /** The rate limiter denied a heart click before any state write. */
  "hearts.click.rejected": {
    level: "info",
    message: "heart click rejected",
    payload: {} as { reason: "rate_limited" },
  },
  /** Cap rejected admission before any fleet selection work. */
  "stream.slot.rejected": {
    level: "info",
    message: "stream slot rejected",
    payload: {} as { reason: "cap_invalid" },
  },
  /** Forwarded state; via is notify, reconcile, hydrate, or pending. */
  "email.stream.push": {
    level: "info",
    message: "email stream push",
    payload: {} as { state: string; via: string },
  },
  /** A matching-session notification was already forwarded. */
  "email.stream.push.suppressed": {
    level: "info",
    message: "email stream push suppressed",
    payload: {} as { state: string },
  },
  /** A session-keyed notification reached a stream with a different key. */
  "email.stream.notify.foreign": {
    level: "warn",
    message: "email stream notify foreign",
    payload: {} as Record<string, never>,
  },
  /** The notification referenced a send this stream is not tracking. */
  "email.stream.notify.skipped": {
    level: "info",
    message: "email stream notify skipped",
    payload: {} as { state: string },
  },
  /** proofDigests mirrors teller's own issued event without logging the address. */
  "rx.claim.issued": {
    level: "info",
    message: "claim issued",
    payload: {} as { proofDigests: number },
  },
  /** Abuse protection rejected the claim before any Teller work. */
  "rx.claim.rejected": {
    level: "info",
    message: "claim rejected",
    payload: {} as {
      reason: "cap_invalid" | "rate_limited";
    },
  },
  /** The claim pipeline failed at fetch, verification, or signing. */
  "rx.claim.failed": {
    level: "error",
    message: "claim failed",
    payload: {} as FailurePayload,
  },
  /** A verified delivery event referenced an unknown send tag. */
  "email.delivery.rejected": {
    level: "warn",
    message: "email event rejected",
    payload: {} as { tag: string; reason: "unknown_tag" },
  },
  /** The transition applied or was an idempotent stale redelivery. */
  "email.delivery.received": {
    level: "info",
    message: "email event",
    payload: {} as {
      tag: string;
      state: "sent" | "failed";
      result: "applied" | "stale";
    },
  },
  "process.exception.fatal": {
    level: "error",
    message: "uncaught process exception",
    payload: {} as { err: string },
  },
  "process.promise.rejected": {
    level: "error",
    message: "unhandled promise rejection",
    payload: {} as { err: string },
  },
} satisfies Record<string, EventDefinition>;

export type EventName = keyof typeof EVENTS;
export type EventPayload<K extends EventName> = (typeof EVENTS)[K]["payload"];
