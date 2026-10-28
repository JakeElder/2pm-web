import { and, desc, eq, sql } from "drizzle-orm";

import type { Db } from "./db";
import {
  emailAddresses,
  emails,
  type EmailState,
  STATE_RANK,
  verificationEmails,
} from "./db/schema";
import { databaseError } from "./errors";
import { Logger } from "./log";
import type { VerificationState } from "./schemas";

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
          return "stale";
        }
        await tx
          .update(emails)
          .set({ state, stateAt: at })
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
          : row.attempts > 0
            ? "incorrect"
            : "idle",
      };
    } catch (err) {
      throw databaseError("email-delivery.latest-for-session", err);
    }
  }
}

export const scheduleTimerConfirmation = (
  db: Db,
  id: string,
  delayMs = 2_000,
): void => {
  setTimeout(() => {
    void EmailDelivery.recordEvent(db, id, "sent", new Date()).catch(
      (err: unknown) => {
        Logger.event("email.delivery.timer-failed", {
          err: "TIMER_CONFIRMATION_FAILED",
          operation: "email-delivery.record-event",
          cause: err instanceof Error ? err.message : String(err),
        });
      },
    );
  }, delayMs);
};
