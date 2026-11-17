import { createRequire } from "node:module";

import type { Logger as PinoLogger } from "pino";
import PinoPretty from "pino-pretty";

import { config } from "./config";
import { type EventName, type EventPayload, EVENTS } from "./events";

// require leaves pino visible to OTel's CJS patch in Vite and rolldown.
// Lazy creation guarantees the preload SDK registers before the logger exists.
// Production emits NDJSON; development stays human-readable.
const create = (): PinoLogger => {
  const { pino } = createRequire(import.meta.url)(
    "pino",
  ) as typeof import("pino");
  const color = !!process.stdout.isTTY;
  const options = { level: config.LOG_LEVEL, base: null };
  if (process.env.NODE_ENV === "production") {
    return pino(options);
  }
  return pino(
    options,
    PinoPretty({
      colorize: color,
      translateTime: "SYS:HH:MM:ss",
      ignore: "pid,hostname,event\\.name",
      customPrettifiers: {
        diff: (value) => `\n${String(value).trimEnd()}`,
        // Aligned env lines distinguish explicit values from defaults by marker and color.
        env: (v) =>
          "\n" +
          Object.entries(v as Record<string, { value: string; source: string }>)
            .map(([k, { value, source }]) => {
              const marker = source === "default" ? "□" : "■";
              if (!color) {
                return `  ${marker} ${k}: ${value}`;
              }
              const keyCode = source === "default" ? 34 : 37;
              return `  \x1b[90m${marker}\x1b[0m \x1b[${keyCode}m${k}\x1b[0m: \x1b[35m${value}\x1b[0m`;
            })
            .join("\n"),
      },
    }),
  );
};

let instance: PinoLogger | undefined;
let abuseEvaluationInstance: PinoLogger | undefined;
const get = (): PinoLogger => (instance ??= create());
const getAbuseEvaluation = (): PinoLogger =>
  (abuseEvaluationInstance ??= get().child({}, { level: "debug" }));

type LogFields = Record<string, unknown>;

/** Process-wide logger using pino's fields-first contract; fields never carry secrets.
 * Level methods cover operational lines, while named events use the ./events taxonomy.
 * The static-only namespace favors cohesion over tree-shaking at this size. */
export class Logger {
  static debug(fields: LogFields, msg: string): void {
    get().debug(fields, msg);
  }

  static info(fields: LogFields, msg: string): void {
    get().info(fields, msg);
  }

  static warn(fields: LogFields, msg: string): void {
    get().warn(fields, msg);
  }

  static error(fields: LogFields, msg: string): void {
    get().error(fields, msg);
  }

  /** Emits provider diagnostics under their independent verbosity setting. */
  static abuseProtectionEvaluated(
    payload: EventPayload<"abuse.protection.evaluated">,
  ): void {
    if (config.ABUSE_PROTECTION_LOG_LEVEL !== "debug") {
      return;
    }
    const def = EVENTS["abuse.protection.evaluated"];
    getAbuseEvaluation()[def.level](
      { "event.name": "abuse.protection.evaluated", ...payload },
      def.message,
    );
  }

  /** Failed-closed is an error; failed-open retains the registry warning. */
  static abuseProtectionFailed(
    payload: EventPayload<"abuse.protection.failed">,
  ): void {
    const def = EVENTS["abuse.protection.failed"];
    const level = payload.outcome === "failed_closed" ? "error" : def.level;
    get()[level](
      { "event.name": "abuse.protection.failed", ...payload },
      def.message,
    );
  }

  /** Ships a registered event with its exact payload and configured level. */
  static event<K extends EventName>(name: K, payload: EventPayload<K>): void {
    const def = EVENTS[name];
    const fields: LogFields = { "event.name": name, ...payload };
    get()[def.level](fields, def.message);
  }
}
