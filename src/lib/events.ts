import type { AppErrorContext } from "./errors";

export type RateLimitOperation =
  "api.rx-claims" | "email-addresses.request-code" | "hearts.click";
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

export const EVENTS = {
  "email.submission.accepted": {
    level: "info",
    message: "email submitted",
    payload: {} as { emailId: string },
  },
  "email.submission.rejected": {
    level: "info",
    message: "email submission rejected",
    payload: {} as {
      reason: "cap_invalid" | "rate_limited";
    },
  },
  "abuse.protection.evaluated": {
    level: "debug",
    message: "abuse protection evaluated",
    payload: {} as AbuseProtectionEvaluation,
  },
  "abuse.protection.failed": {
    level: "warn",
    message: "abuse protection evaluation failed",
    payload: {} as AbuseProtectionFailure,
  },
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
  "server.request.failed": {
    level: "error",
    message: "request failed",
    payload: {} as FailurePayload,
  },
  "database.pool.failed": {
    level: "error",
    message: "database pool client failed",
    payload: {} as { pool: "application"; err: string },
  },
  "counter.flush.failed": {
    level: "error",
    message: "counter flush failed",
    payload: {} as { err: string; batch: number },
  },
  "hearts.valkey.fallback": {
    level: "warn",
    message: "hearts total served from the db mirror",
    payload: {} as { operation: string; err: string },
  },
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
  "valkey.client.failed": {
    level: "error",
    message: "valkey client failed",
    payload: {} as { err: string },
  },
  "email.events.bus.failed": {
    level: "error",
    message: "email events bus failed",
    payload: {} as { err: string },
  },
  "hearts.click.rejected": {
    level: "info",
    message: "heart click rejected",
    payload: {} as { reason: "rate_limited" },
  },
  "stream.slot.rejected": {
    level: "info",
    message: "stream slot rejected",
    payload: {} as { reason: "cap_invalid" },
  },
  "email.stream.push": {
    level: "info",
    message: "email stream push",
    payload: {} as { state: string; via: string },
  },
  "email.stream.push.suppressed": {
    level: "info",
    message: "email stream push suppressed",
    payload: {} as { state: string },
  },
  "email.stream.notify.foreign": {
    level: "warn",
    message: "email stream notify foreign",
    payload: {} as Record<string, never>,
  },
  "email.stream.notify.skipped": {
    level: "info",
    message: "email stream notify skipped",
    payload: {} as { state: string },
  },
  "rx.claim.issued": {
    level: "info",
    message: "claim issued",
    payload: {} as { proofDigests: number },
  },
  "rx.claim.rejected": {
    level: "info",
    message: "claim rejected",
    payload: {} as {
      reason: "cap_invalid" | "rate_limited";
    },
  },
  "rx.claim.failed": {
    level: "error",
    message: "claim failed",
    payload: {} as FailurePayload,
  },
  "email.delivery.rejected": {
    level: "warn",
    message: "email event rejected",
    payload: {} as { tag: string; reason: "unknown_tag" },
  },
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
