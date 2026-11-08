import { eq, sql } from "drizzle-orm";

import type { Db } from "./db";
import { appState } from "./db/schema";
import { databaseError } from "./errors";
import { Logger } from "./log";
import { withOperationSpan } from "./otel";

const COUNTER_ID = "hit_counter";
const FLUSH_INTERVAL_MS = 50;

export class Counter {
  private static pending = 0;
  private static flushPromise: Promise<void> | undefined;

  static async get(db: Db): Promise<number> {
    try {
      const [row] = await db
        .select({ value: appState.value })
        .from(appState)
        .where(eq(appState.id, COUNTER_ID));
      return row?.value ?? 0;
    } catch (err) {
      throw databaseError("counter.get", err);
    }
  }

  static increment(db: Db): Promise<void> {
    Counter.pending += 1;
    Counter.flushPromise ??= Counter.flushAfterDelay(db);
    return Counter.flushPromise;
  }

  private static async flushAfterDelay(db: Db): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, FLUSH_INTERVAL_MS));
    const batch = Counter.pending;
    Counter.pending -= batch;
    try {
      await withOperationSpan("counter.flush", () =>
        Counter.performIncrement(db, batch),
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
        Counter.flushPromise = Counter.flushAfterDelay(db);
      }
    }
  }

  private static async performIncrement(
    db: Db,
    batch: number,
  ): Promise<void> {
    try {
      await db
        .insert(appState)
        .values({ id: COUNTER_ID, value: batch })
        .onConflictDoUpdate({
          target: appState.id,
          set: { value: sql`${appState.value} + ${batch}` },
        });
    } catch (err) {
      throw databaseError("counter.flush", err);
    }
  }
}
