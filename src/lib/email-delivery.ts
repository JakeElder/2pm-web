import { and, desc, eq, sql } from "drizzle-orm";
import type { Db } from "./db";
import {
  emailAddresses,
  emails,
  STATE_RANK,
  type EmailState,
} from "./db/schema";

export const EMAIL_STATUS_CHANNEL = "email_status";

export class EmailDelivery {
  static async recordEvent(
    db: Db,
    id: string,
    state: EmailState,
    at: Date,
  ): Promise<"applied" | "stale" | "unknown"> {
    return db.transaction(async (tx) => {
      const [row] = await tx
        .select({ state: emails.state, sessionId: emailAddresses.sessionId })
        .from(emails)
        .innerJoin(emailAddresses, eq(emails.addressId, emailAddresses.id))
        .where(eq(emails.id, id))
        .for("update", { of: emails });
      if (!row) return "unknown";
      if (STATE_RANK[state] <= STATE_RANK[row.state]) return "stale";
      await tx
        .update(emails)
        .set({ state, stateAt: at })
        .where(eq(emails.id, id));
      await tx.execute(
        sql`select pg_notify(${EMAIL_STATUS_CHANNEL}, ${JSON.stringify({ sessionId: row.sessionId, emailId: id, state })})`,
      );
      return "applied";
    });
  }

  static async latestForSession(
    db: Db,
    sessionId: string,
  ): Promise<{ id: string; state: EmailState } | null> {
    const [row] = await db
      .select({ id: emails.id, state: emails.state })
      .from(emails)
      .innerJoin(emailAddresses, eq(emails.addressId, emailAddresses.id))
      .where(
        and(
          eq(emailAddresses.sessionId, sessionId),
          eq(emails.kind, "verification"),
        ),
      )
      .orderBy(desc(emails.createdAt), desc(emails.id))
      .limit(1);
    return row ?? null;
  }
}
