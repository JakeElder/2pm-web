import type { AppErrorContext } from "./errors";

type EventDefinition = {
  level: "debug" | "info" | "warn" | "error";
  message: string;
  payload: object;
};

/**
 * The logging event taxonomy. Each entry is the complete contract for one
 * OTel event.name: severity, human message, and exact structured payload.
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
  /** A verification send failed; error context excludes request payloads. */
  "email.submission.failed": {
    level: "error",
    message: "email submission failed",
    payload: {} as { err: string } & Partial<AppErrorContext>,
  },
  /** An unexpected request failure; details stay out of the client response. */
  "server.request.failed": {
    level: "error",
    message: "request failed",
    payload: {} as { err: string },
  },
  /** The claim page could not sign its payload with the configured key. */
  "email.claim.failed": {
    level: "error",
    message: "claim failed",
    payload: {} as { err: string },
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
} satisfies Record<string, EventDefinition>;

export type EventName = keyof typeof EVENTS;
export type EventPayload<K extends EventName> = (typeof EVENTS)[K]["payload"];
