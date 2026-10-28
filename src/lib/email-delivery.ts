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

/** The pg channel carrying { sessionId, emailId, state } on applied transitions. */
export const EMAIL_STATUS_CHANNEL = "email_status";

/** Send lifecycle transitions and session snapshots for SSE hydration. */
export class EmailDelivery {
  /**
   * Applies a webhook event to one send row, rank-guarded, in one tx with
   * the pg_notify - the notification commits or rolls back with the update.
   *
   * @param db - database handle; a tx handle drops in as the same shape
   * @returns "applied" | "stale" (redelivery, dropped) | "unknown" (tag id)
   */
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
          // of: narrows the lock to the emails row, not the joined address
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

  /**
   * Reads the latest send with its address for SSE hydration.
   * Consumption means valid; otherwise attempts mean incorrect.
   */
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
        // id desc breaks same-ms resubmit ties (uuidv7 is time-ordered)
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

/**
 * Timer-mode confirmation: applies the sent transition locally after a
 * fixed delay, standing in for an ESP delivery webhook. For lanes and
 * stacks where no hook ever arrives; rank-guarded like the hook path.
 */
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
