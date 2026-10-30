import { and, desc, eq, sql } from "drizzle-orm";

import type { Db } from "./db";
import {
  emailAddresses,
  emails,
  type EmailState,
  STATE_RANK,
  TERMINAL,
  verificationEmails,
} from "./db/schema";
import { databaseError } from "./errors";
import { VERIFICATION_MAX_ATTEMPTS, type VerificationState } from "./schemas";

export const EMAIL_STATUS_CHANNEL = "email_status";

export class EmailDelivery {
  static async recordEvent(
    db: Db,
    id: string,
    state: EmailState,
    at: Date,
  ): Promise<"applied" | "stale" | "unknown"> {
    try {
      return await db.transaction(async (tx) => {
        const [row] = await tx
          .select({ state: emails.state, sessionId: emailAddresses.sessionId })
          .from(emails)
          .innerJoin(emailAddresses, eq(emails.addressId, emailAddresses.id))
          .where(eq(emails.id, id))
          .for("update", { of: emails });
        if (!row) {
          return "unknown";
        }
        if (STATE_RANK[state] <= STATE_RANK[row.state]) {
          if (state === "sent" && TERMINAL.has(row.state)) {
            await tx
              .update(emails)
              .set({ sentToProducerAt: at })
              .where(eq(emails.id, id));
          }
          return "stale";
        }
        const confirmedAt =
          state === "sent"
            ? { sentToProducerAt: at }
            : state === "delivered"
              ? { deliveredAt: at }
              : {};
        await tx
          .update(emails)
          .set({ state, ...confirmedAt })
          .where(eq(emails.id, id));
        await tx.execute(
          sql`select pg_notify(${EMAIL_STATUS_CHANNEL}, ${JSON.stringify({ sessionId: row.sessionId, emailId: id, state })})`,
        );
        return "applied";
      });
    } catch (err) {
      throw databaseError("email-delivery.record-event", err);
    }
  }

  static async latestForSession(
    db: Db,
    sessionId: string,
  ): Promise<{
    id: string;
    address: string;
    state: EmailState;
    verificationState: VerificationState;
  } | null> {
    try {
      const [row] = await db
        .select({
          id: emails.id,
          address: emailAddresses.address,
          state: emails.state,
          attempts: verificationEmails.attempts,
          consumedAt: verificationEmails.consumedAt,
        })
        .from(emails)
        .innerJoin(emailAddresses, eq(emails.addressId, emailAddresses.id))
        .innerJoin(
          verificationEmails,
          eq(verificationEmails.emailId, emails.id),
        )
        .where(
          and(
            eq(emailAddresses.sessionId, sessionId),
            eq(emails.kind, "verification"),
          ),
        )
        .orderBy(desc(emails.createdAt), desc(emails.id))
        .limit(1);
      if (!row) {
        return null;
      }
      return {
        id: row.id,
        address: row.address,
        state: row.state,
        verificationState: row.consumedAt
          ? "valid"
          : row.attempts >= VERIFICATION_MAX_ATTEMPTS
            ? "locked"
            : row.attempts > 0
              ? "incorrect"
              : "idle",
      };
    } catch (err) {
      throw databaseError("email-delivery.latest-for-session", err);
    }
  }
}
