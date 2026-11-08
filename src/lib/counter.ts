import { eq, sql } from "drizzle-orm";

import type { Db } from "./db";
import { appState } from "./db/schema";
import { databaseError } from "./errors";

const COUNTER_ID = "hit_counter";

export class Counter {
  // Queue before pool checkout so each web process has one counter writer.
  private static incrementQueue: Promise<void> = Promise.resolve();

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

  static increment(db: Db): Promise<number> {
    const result = Counter.incrementQueue.then(() =>
      Counter.performIncrement(db),
    );
    Counter.incrementQueue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  private static async performIncrement(db: Db): Promise<number> {
    try {
      const [row] = await db
        .insert(appState)
        .values({ id: COUNTER_ID, value: 1 })
        .onConflictDoUpdate({
          target: appState.id,
          set: { value: sql`${appState.value} + 1` },
        })
        .returning({ value: appState.value });
      if (!row) {
        throw new Error("counter increment returned no row");
      }
      return row.value;
    } catch (err) {
      throw databaseError("counter.increment", err);
    }
  }
}
