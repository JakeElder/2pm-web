import { createRequire } from "node:module";

import type { Logger as PinoLogger } from "pino";
import PinoPretty from "pino-pretty";

import { config } from "./config";
import { type EventName, type EventPayload, EVENTS } from "./events";

// require leaves pino visible to OTel's CJS patch in vite and rolldown.
// Lazy init guarantees the preload SDK registers before logger creation.
// Stdout stays human-readable; OTLP carries structured records and host attrs.
const create = (): PinoLogger => {
  const { pino } = createRequire(import.meta.url)(
    "pino",
  ) as typeof import("pino");
  const color = !!process.stdout.isTTY;
  return pino(
    { level: config.LOG_LEVEL, base: null },
    PinoPretty({
      colorize: color,
      translateTime: "SYS:HH:MM:ss",
      ignore: "pid,hostname,event\\.name",
      customPrettifiers: {
        // The env report uses aligned lines and distinguishes explicit values
        // from defaults by marker and color.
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
const get = (): PinoLogger => (instance ??= create());

type LogFields = Record<string, unknown>;

/**
 * Single process-wide logger.
 *
 * Structured fields first, message second (the pino contract); neither
 * ever carries secrets. Static-only namespace - cohesion over
 * tree-shaking at this size.
 *
 * The level methods are for operational lines outside the event taxonomy.
 * Named events go through {@link event}, whose name and payload are checked
 * against the registry in ./events.
 */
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

  /** Ship a registered event with its exact payload and configured level. */
  static event<K extends EventName>(name: K, payload: EventPayload<K>): void {
    const def = EVENTS[name];
    const fields: LogFields = { "event.name": name, ...payload };
    get()[def.level](fields, def.message);
  }
}
