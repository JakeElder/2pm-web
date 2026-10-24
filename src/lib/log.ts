import { pino } from "pino";
import PinoPretty from "pino-pretty";
import { config } from "./config";

const logger = config.LOG_PRETTY
  ? pino(
      { level: config.LOG_LEVEL },
      PinoPretty({
        colorize: true,
        translateTime: "SYS:HH:MM:ss",
        ignore: "pid,hostname",
      }),
    )
  : pino({ level: config.LOG_LEVEL });

export class Logger {
  static debug(fields: Record<string, unknown>, msg: string): void {
    logger.debug(fields, msg);
  }

  static info(fields: Record<string, unknown>, msg: string): void {
    logger.info(fields, msg);
  }

  static warn(fields: Record<string, unknown>, msg: string): void {
    logger.warn(fields, msg);
  }

  static error(fields: Record<string, unknown>, msg: string): void {
    logger.error(fields, msg);
  }
}
