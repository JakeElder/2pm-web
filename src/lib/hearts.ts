import { and, eq, gt, ne, sql } from "drizzle-orm";

import type { Db } from "./db";
import { appState, sessions } from "./db/schema";
import { databaseError } from "./errors";
import { withOperationSpan } from "./otel";

const HEARTS_STATE_ID = "hearts";

export type HeartState = { total: number; hearted: boolean };

const readTotal = (db: Db): Promise<number> =>
  db
    .select({ value: appState.value })
    .from(appState)
    .where(eq(appState.id, HEARTS_STATE_ID))
    .then(([row]) => row?.value ?? 0);

export class Hearts {
  static async snapshot(db: Db, sessionId?: string): Promise<HeartState> {
    try {
      return await withOperationSpan("hearts.snapshot", async () => {
        if (!sessionId) {
          return { total: await readTotal(db), hearted: false };
        }
        const [row] = await db
          .select({ heartGiven: sessions.heartGiven })
          .from(sessions)
          .where(
            and(eq(sessions.id, sessionId), gt(sessions.expiresAt, new Date())),
          );
        return {
          total: await readTotal(db),
          hearted: row?.heartGiven ?? false,
        };
      });
    } catch (err) {
      throw databaseError("hearts.snapshot", err);
    }
  }

  /**
   * Set this session's heart. The conditional UPDATE matches only on a
   * transition, so repeats are no-ops and the total moves only on a flip.
   */
  static async set(
    db: Db,
    sessionId: string,
    give: boolean,
  ): Promise<HeartState> {
    try {
      return await withOperationSpan("hearts.set", () =>
        db.transaction(async (tx) => {
          const [row] = await tx
            .update(sessions)
            .set({ heartGiven: give })
            .where(
              and(eq(sessions.id, sessionId), ne(sessions.heartGiven, give)),
            )
            .returning({ heartGiven: sessions.heartGiven });
          if (!row) {
            return { total: await readTotal(tx), hearted: give };
          }
          const [state] = await tx
            .insert(appState)
            .values({ id: HEARTS_STATE_ID, value: give ? 1 : -1 })
            .onConflictDoUpdate({
              target: appState.id,
              set: { value: sql`${appState.value} + excluded.value` },
            })
            .returning({ value: appState.value });
          return { total: state.value, hearted: give };
        }),
      );
    } catch (err) {
      throw databaseError("hearts.set", err);
    }
  }
}
