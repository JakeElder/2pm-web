import { createRequire } from "node:module";
import type { Logger as PinoLogger } from "pino";
import PinoPretty from "pino-pretty";
import { config } from "./config";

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
      ignore: "pid,hostname",
      customPrettifiers: {
        env: (v) =>
          "\n" +
          Object.entries(v as Record<string, { value: string; source: string }>)
            .map(([k, { value, source }]) => {
              const marker = source === "default" ? "□" : "■";
              if (!color) return `  ${marker} ${k}: ${value}`;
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

const withEvent = (fields: LogFields, event: string | undefined): LogFields =>
  event ? { "event.name": event, ...fields } : fields;

export class Logger {
  static debug(fields: LogFields, msg: string, event?: string): void {
    get().debug(withEvent(fields, event), msg);
  }

  static info(fields: LogFields, msg: string, event?: string): void {
    get().info(withEvent(fields, event), msg);
  }

  static warn(fields: LogFields, msg: string, event?: string): void {
    get().warn(withEvent(fields, event), msg);
  }

  static error(fields: LogFields, msg: string, event?: string): void {
    get().error(withEvent(fields, event), msg);
  }
}
