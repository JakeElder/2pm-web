import { trace } from "@opentelemetry/api";

import {
  type EventName,
  type EventPayload,
  EVENTS,
} from "../../src/lib/events";

/**
 * Shared Logger mock: one complete surface for every consumer, because
 * mock.module is process-global and any file's registration can win the
 * module registry for the whole run.
 */
export type MockLogEntry = {
  name: EventName;
  level: string;
  msg: string;
  fields: Record<string, unknown>;
  spanId?: string;
};

const entry = (
  name: EventName,
  fields: Record<string, unknown>,
  level: string,
  withSpanId: boolean,
): MockLogEntry => {
  const e: MockLogEntry = {
    name,
    level,
    msg: EVENTS[name].message,
    fields: { "event.name": name, ...fields },
  };
  if (withSpanId) {
    e.spanId = trace.getActiveSpan()?.spanContext().spanId;
  }
  return e;
};

export const makeLogger = (options: { traceSpans?: boolean } = {}) => {
  const logs: MockLogEntry[] = [];
  const withSpanId = options.traceSpans === true;
  const record = (
    name: EventName,
    fields: Record<string, unknown>,
    level: string,
  ): void => {
    logs.push(entry(name, fields, level, withSpanId));
  };
  return {
    logs,
    Logger: class {
      static debug(): void {}
      static info(): void {}
      static warn(): void {}
      static error(): void {}
      static abuseProtectionEvaluated(
        payload: EventPayload<"abuse.protection.evaluated">,
      ): void {
        record(
          "abuse.protection.evaluated",
          payload,
          EVENTS["abuse.protection.evaluated"].level,
        );
      }
      static abuseProtectionFailed(
        payload: EventPayload<"abuse.protection.failed">,
      ): void {
        record(
          "abuse.protection.failed",
          payload,
          payload.outcome === "failed_closed"
            ? "error"
            : EVENTS["abuse.protection.failed"].level,
        );
      }
      static event<K extends EventName>(
        name: K,
        payload: EventPayload<K>,
      ): void {
        record(name, payload, EVENTS[name].level);
      }
    },
  };
};

/** Build the expected entry for toEqual/objectContaining assertions. */
export const expectLog = (
  name: EventName,
  fields: Record<string, unknown>,
  level?: string,
): MockLogEntry => ({
  name,
  level: level ?? EVENTS[name].level,
  msg: EVENTS[name].message,
  fields: { "event.name": name, ...fields },
});
