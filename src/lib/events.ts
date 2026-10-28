import type { AppErrorContext } from "./errors";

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
    payload: {} as { reason: "cap_invalid" },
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
  "server.request.failed": {
    level: "error",
    message: "request failed",
    payload: {} as FailurePayload,
  },
  "database.pool.failed": {
    level: "error",
    message: "database pool client failed",
    payload: {} as { err: string },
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
  "email.claim.failed": {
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
  "email.delivery.timer-failed": {
    level: "error",
    message: "timer delivery confirmation failed",
    payload: {} as FailurePayload,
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
