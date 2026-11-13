import type { AppErrorContext } from "./errors";

export type AbuseProtectionOperation =
  "api.rx-claims" | "email-addresses.request-code" | "hearts.click";
// Cap guards only challenge-worthy operations; hearts stays Arcjet-only.
export type CapOperation = "api.rx-claims" | "email-addresses.request-code";
export type AbuseProtectionErrorStage =
  "fingerprint" | "local_rule" | "remote_decision";
export type AbuseProtectionErrorReason =
  "client_ip_missing" | "provider_error" | "user_agent_missing";

type AbuseProtectionEvaluation = {
  operation: AbuseProtectionOperation;
  provider: "arcjet" | "cap";
  outcome: "allowed" | "dry_run";
  decisionId?: string;
  rules?: {
    type: string;
    state: "CACHED" | "DRY_RUN" | "NOT_RUN" | "RUN";
    conclusion: "ALLOW" | "CHALLENGE" | "DENY" | "ERROR";
  }[];
  rateLimit?: { max: number; remaining: number; reset: number };
  ipProvenance?: string;
  ipVerified?: boolean;
};

type AbuseProtectionFailure = FailurePayload & {
  operation: AbuseProtectionOperation;
  provider: "arcjet" | "cap";
  outcome: "failed_closed" | "failed_open";
  decisionId?: string;
  errorStage?: AbuseProtectionErrorStage;
  errorReason?: AbuseProtectionErrorReason;
  ipProvenance?: string;
  ipVerified?: boolean;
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

/**
 * The logging event taxonomy. Each entry names one OTel event with its
 * default severity, human message, and exact structured payload.
 *
 * Names are low-cardinality, dot-separated snake_case components:
 * domain.entity.action-or-outcome. The same name keeps the same semantics
 * and schema; occurrence-specific values belong in the payload. Outcomes
 * use accepted/failed/received consistently rather than prose or tenses.
 *
 * Payloads carry opaque handles and operational facts, never email
 * addresses, message contents, tokens, or other credentials. Correlate an
 * emailId with its address through the access-controlled database, not logs.
 * New payload fields need the same PII review as new event names.
 */
export const EVENTS = {
  /** A verification send was accepted; emailId is the correlation handle. */
  "email.submission.accepted": {
    level: "info",
    message: "email submitted",
    payload: {} as { emailId: string },
  },
  /** Cap rejected a submission before any address or email work. */
  "email.submission.rejected": {
    level: "info",
    message: "email submission rejected",
    payload: {} as {
      reason:
        "cap_invalid" | "arcjet_bot" | "arcjet_email" | "arcjet_rate_limited";
    },
  },
  /** Arcjet denied a heart click before any state was written. */
  "hearts.click.rejected": {
    level: "info",
    message: "heart click rejected",
    payload: {} as { reason: "arcjet_rate_limited" },
  },
  /** Routine provider diagnostics, enabled independently of LOG_LEVEL. */
  "abuse.protection.evaluated": {
    level: "debug",
    message: "abuse protection evaluated",
    payload: {} as AbuseProtectionEvaluation,
  },
  /** Failed-open is warn; the dedicated logger escalates failed-closed. */
  "abuse.protection.failed": {
    level: "warn",
    message: "abuse protection evaluation failed",
    payload: {} as AbuseProtectionFailure,
  },
  /** A verification send failed; error context excludes request payloads. */
  "email.submission.failed": {
    level: "error",
    message: "email submission failed",
    payload: {} as FailurePayload,
  },
  /** Runtime config has hydrated its initial application-owned values. */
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
  /** An unexpected request failure; details stay out of the client response. */
  "server.request.failed": {
    level: "error",
    message: "request failed",
    payload: {} as FailurePayload,
  },
  /** A background pg pool client failed; the pool remains available. */
  "database.pool.failed": {
    level: "error",
    message: "database pool client failed",
    payload: {} as { pool: "application"; err: string },
  },
  /** A batched counter flush failed; pending deltas are retried. */
  "counter.flush.failed": {
    level: "error",
    message: "counter flush failed",
    payload: {} as { err: string; batch: number },
  },
  /** The dedicated LISTEN connection failed or could not be established. */
  "database.listener.failed": {
    level: "error",
    message: "database listener failed",
    payload: {} as { err: string },
  },
  /** The dedicated LISTEN connection was restored after a failure. */
  "database.listener.reconnected": {
    level: "info",
    message: "database listener reconnected",
    payload: {} as Record<string, never>,
  },
  /** A Valkey client connection failed; the owning component keeps retrying. */
  "valkey.client.failed": {
    level: "error",
    message: "valkey client failed",
    payload: {} as { err: string },
  },
  /** A Valkey email publication or subscription failed after retries. */
  "email.events.bus.failed": {
    level: "error",
    message: "email events bus failed",
    payload: {} as { err: string },
  },
  /** A stream forwarded a state to its client; via is notify|reconcile|hydrate|pending. */
  "email.stream.push": {
    level: "info",
    message: "email stream push",
    payload: {} as { state: string; via: string },
  },
  /** A matching-session notification arrived for an already-forward state. */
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
  /** A session notification referenced a send this stream is not tracking. */
  "email.stream.notify.skipped": {
    level: "info",
    message: "email stream notify skipped",
    payload: {} as { state: string },
  },
  /** A claim was served; proofDigests mirrors teller's own issued event. */
  "rx.claim.issued": {
    level: "info",
    message: "claim issued",
    payload: {} as { proofDigests: number },
  },
  /** Cap or Arcjet rejected a claim before any Teller work. */
  "rx.claim.rejected": {
    level: "info",
    message: "claim rejected",
    payload: {} as {
      reason: "cap_invalid" | "arcjet_denied" | "arcjet_rate_limited";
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
  /** A delivery event was applied or was an idempotent stale redelivery. */
  "email.delivery.received": {
    level: "info",
    message: "email event",
    payload: {} as {
      tag: string;
      state: "sent" | "failed";
      result: "applied" | "stale";
    },
  },
  /** An uncaught exception reached the fatal process backstop. */
  "process.exception.fatal": {
    level: "error",
    message: "uncaught process exception",
    payload: {} as { err: string },
  },
  /** An unhandled rejection reached the fatal process backstop. */
  "process.promise.rejected": {
    level: "error",
    message: "unhandled promise rejection",
    payload: {} as { err: string },
  },
} satisfies Record<string, EventDefinition>;

export type EventName = keyof typeof EVENTS;
export type EventPayload<K extends EventName> = (typeof EVENTS)[K]["payload"];
