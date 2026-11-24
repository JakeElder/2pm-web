import { and, eq, gt, ne } from "drizzle-orm";

import type { Db } from "./db";
import { appState, sessions } from "./db/schema";
import { databaseError } from "./errors";
import { Logger } from "./log";
import { withOperationSpan } from "./otel";
import { appValkey } from "./valkey";

export const HEARTS_STATE_ID = "heart_count";
const HEARTS_TOTAL_KEY = "2pm-web:hearts-total";

export type HeartState = { total: number; hearted: boolean };

const readTotalKv = async (): Promise<number> => {
  const raw = await appValkey().get(HEARTS_TOTAL_KEY);
  return raw === null ? 0 : Number(raw);
};

/** Degraded-mode total; the database mirror becomes stale as the Valkey tally moves. */
const readTotalDb = (db: Db): Promise<number> =>
  db
    .select({ value: appState.value })
    .from(appState)
    .where(eq(appState.id, HEARTS_STATE_ID))
    .then(([row]) => row?.value ?? 0);

const readHearted = async (db: Db, sessionId: string): Promise<boolean> => {
  const [row] = await db
    .select({ heartGiven: sessions.heartGiven })
    .from(sessions)
    .where(and(eq(sessions.id, sessionId), gt(sessions.expiresAt, new Date())));
  return row?.heartGiven ?? false;
};

export class Hearts {
  static async snapshot(db: Db, sessionId?: string): Promise<HeartState> {
    try {
      return await withOperationSpan("hearts.snapshot", async () => {
        const hearted = sessionId ? await readHearted(db, sessionId) : false;
        try {
          return { total: await readTotalKv(), hearted };
        } catch (err) {
          Logger.event("hearts.valkey.fallback", {
            operation: "hearts.snapshot",
            err: String(err),
          });
          return { total: await readTotalDb(db), hearted };
        }
      });
    } catch (err) {
      throw databaseError("hearts.snapshot", err);
    }
  }

  /** Sets this session's heart with an optimistic Valkey delta. The conditional
   * UPDATE matches only a flip, and the delta rolls back on no flip or db failure,
   * so repeats and retries after a lost response cannot double-count. */
  static async set(
    db: Db,
    sessionId: string,
    give: boolean,
  ): Promise<HeartState> {
    try {
      return await withOperationSpan("hearts.set", async () => {
        const delta = give ? 1 : -1;
        const kv = appValkey();
        await kv.incrby(HEARTS_TOTAL_KEY, delta);
        let flipped: boolean;
        try {
          const [row] = await db
            .update(sessions)
            .set({ heartGiven: give })
            .where(
              and(eq(sessions.id, sessionId), ne(sessions.heartGiven, give)),
            )
            .returning({ heartGiven: sessions.heartGiven });
          flipped = Boolean(row);
        } catch (err) {
          await kv.incrby(HEARTS_TOTAL_KEY, -delta).catch(() => undefined);
          throw err;
        }
        if (!flipped) {
          await kv.incrby(HEARTS_TOTAL_KEY, -delta);
        }
        return { total: await readTotalKv(), hearted: give };
      });
    } catch (err) {
      throw databaseError("hearts.set", err);
    }
  }
}
