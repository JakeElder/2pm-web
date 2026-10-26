import type { AppErrorContext } from "./errors";

type EventDefinition = {
  level: "debug" | "info" | "warn" | "error";
  message: string;
  payload: object;
};

export const EVENTS = {
  "email.submission.accepted": {
    level: "info",
    message: "email submitted",
    payload: {} as { emailId: string },
  },
  "email.submission.failed": {
    level: "error",
    message: "email submission failed",
    payload: {} as { err: string } & Partial<AppErrorContext>,
  },
  "server.request.failed": {
    level: "error",
    message: "request failed",
    payload: {} as { err: string },
  },
  "email.claim.failed": {
    level: "error",
    message: "claim failed",
    payload: {} as { err: string },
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
} satisfies Record<string, EventDefinition>;

export type EventName = keyof typeof EVENTS;
export type EventPayload<K extends EventName> = (typeof EVENTS)[K]["payload"];
