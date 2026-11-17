import { config } from "./config";
import { databaseError } from "./errors";
import { Logger } from "./log";
import { withOperationSpan } from "./otel";
import { appValkey } from "./valkey";

const HIT_COUNT_KEY = "2pm-web:hit-count";
const FLUSH_INTERVAL_MS = 50;

/** Per-process hit batching with pending deltas retained for retry after failure. */
export class Counter {
  private static pending = 0;
  private static flushPromise: Promise<void> | undefined;

  /** GET is nil before the first increment; the hit count starts at zero. */
  static async get(): Promise<number> {
    try {
      const value = await appValkey().get(HIT_COUNT_KEY);
      return value === null ? 0 : Number(value);
    } catch (err) {
      throw databaseError("counter.get", err);
    }
  }

  static increment(): Promise<void> {
    Counter.pending += 1;
    Counter.flushPromise ??= Counter.flushAfterDelay();
    return Counter.flushPromise;
  }

  private static async flushAfterDelay(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, FLUSH_INTERVAL_MS));
    const batch = Counter.pending;
    Counter.pending -= batch;
    try {
      await withOperationSpan("counter.flush", () =>
        Counter.performIncrement(batch),
      );
    } catch (err) {
      Counter.pending += batch;
      Logger.event("counter.flush.failed", {
        err: String(databaseError("counter.flush", err)),
        batch,
      });
    } finally {
      Counter.flushPromise = undefined;
      if (Counter.pending > 0) {
        Counter.flushPromise = Counter.flushAfterDelay();
      }
    }
  }

  private static async performIncrement(batch: number): Promise<void> {
    try {
      await appValkey().incrby(HIT_COUNT_KEY, batch);
    } catch (err) {
      throw databaseError("counter.flush", err);
    }
  }
}
