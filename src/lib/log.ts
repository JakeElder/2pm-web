import { createRequire } from "node:module";

import type { Logger as PinoLogger } from "pino";
import PinoPretty from "pino-pretty";

import { config } from "./config";
import { type EventName, type EventPayload, EVENTS } from "./events";

// pino loads through require so the otel pino instrumentation patches it:
// a static import is rolldown-bundled in prod and pre-bundled by vite in
// dev, bypassing the patch both ways (same seam as db/index.ts). Init is
// lazy because instrument.ts imports this module from the preload, where
// module-top code runs BEFORE the SDK registers - first use is always
// post-registration.
//
// Pretty everywhere: stdout is for humans (dev console, kubectl logs);
// the queryable structured record ships via OTLP with severity mapped
// from the pino level. base: null drops the pid/hostname keys - pods carry
// k8s attributes and otel records carry host.name as a resource attr.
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
        // aligned key: value lines instead of a JSON blob (boot env report).
        // filled square + white key = set explicitly; empty square + blue
        // key = from default; values magenta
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
