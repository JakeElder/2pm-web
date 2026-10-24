import { pino } from "pino";
import PinoPretty from "pino-pretty";
import { config } from "./config";

// LOG_PRETTY opts into human output (a dev convenience); the default is
// structured JSON everywhere, so an unconfigured environment always fails
// toward machine-ingestible logs. Stream destination, not a transport:
// worker threads are unreliable inside vite's dev runner.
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

/**
 * Single process-wide logger.
 *
 * Structured fields first, message second (the pino contract); neither
 * ever carries secrets. Static-only namespace - cohesion over
 * tree-shaking at this size.
 */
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
