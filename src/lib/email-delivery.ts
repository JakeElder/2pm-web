import { and, desc, eq, sql } from "drizzle-orm";

import { config } from "./config";
import type { Db } from "./db";
import {
  emailAddresses,
  emails,
  type EmailState,
  STATE_RANK,
  TERMINAL,
  verificationEmails,
} from "./db/schema";
import {
  EMAIL_STATUS_CHANNEL,
  emailEventKey,
  publishEmailEvent,
} from "./email-events-bus";
import { databaseError } from "./errors";
import { logFailure } from "./failure";
import { VERIFICATION_MAX_ATTEMPTS, type VerificationState } from "./schemas";

/** Send lifecycle transitions and session snapshots for SSE hydration. */
export class EmailDelivery {
  static resendInSeconds(createdAt: Date, state: EmailState): number {
    if (state === "failed") {
      return 0;
    }
    return Math.max(
      0,
      Math.ceil(
        (createdAt.getTime() + config.EMAIL_RESEND_COOLDOWN_MS - Date.now()) /
          1000,
      ),
    );
  }

  /**
   * Applies a delivery transition atomically, then publishes the notification
   * after commit. The rank predicate is atomic; a stale or unknown id performs
   * no transition and never publishes.
   *
   * @param db - database handle; a tx handle drops in as the same shape
   * @returns "applied" | "stale" (state unchanged) | "unknown" (tag id)
   */
  static async recordEvent(
    db: Db,
    id: string,
    state: EmailState,
    at: Date,
  ): Promise<"applied" | "stale" | "unknown"> {
    const currentRank = sql`CASE ${emails.state} ${sql.join(
      Object.entries(STATE_RANK).map(
        ([name, rank]) => sql`WHEN ${name} THEN ${rank}`,
      ),
      sql` `,
    )} END`;
    const terminalStates = sql.join(
      [...TERMINAL].map((name) => sql`${name}`),
      sql`, `,
    );
    let result: {
      rows: { outcome: "applied" | "stale" | "unknown"; sessionId: string | null }[];
    };
    try {
      result = await db.execute<{
        outcome: "applied" | "stale" | "unknown";
        sessionId: string | null;
      }>(sql`
        WITH existing AS (
          SELECT id, state FROM emails WHERE id = ${id}
        ), transition AS (
          UPDATE emails
          SET state = ${state},
            sent_to_producer_at = CASE WHEN ${state} = 'sent'
              THEN ${at} ELSE sent_to_producer_at END,
            delivered_at = CASE WHEN ${state} = 'delivered'
              THEN ${at} ELSE delivered_at END
          WHERE emails.id = ${id} AND ${currentRank} < ${STATE_RANK[state]}
          RETURNING (
            SELECT email_addresses.session_id
            FROM email_addresses
            WHERE email_addresses.id = emails.address_id
          ) AS session_id
        ), stale_acceptance AS (
          UPDATE emails
          SET sent_to_producer_at = ${at}
          WHERE emails.id = ${id}
            AND ${state} = 'sent'
            AND NOT EXISTS (SELECT 1 FROM transition)
            AND EXISTS (
              SELECT 1 FROM existing
              WHERE existing.state IN (${terminalStates})
            )
        )
        SELECT CASE
          WHEN EXISTS (SELECT 1 FROM transition)
            THEN 'applied'
          WHEN EXISTS (SELECT 1 FROM existing) THEN 'stale'
          ELSE 'unknown'
        END AS outcome,
        (SELECT session_id FROM transition) AS session_id
      `);
    } catch (err) {
      throw databaseError("email-delivery.record-event", err);
    }
    const { outcome, sessionId } = result.rows[0] ?? {
      outcome: "unknown" as const,
      sessionId: null,
    };
    if (outcome === "applied" && sessionId) {
      // The payload carries the session HMAC, never the raw session id.
      // Publication is at-most-once; it must not fail the applied transition.
      try {
        await publishEmailEvent(
          EMAIL_STATUS_CHANNEL,
          JSON.stringify({
            sessionKey: emailEventKey(sessionId),
            emailId: id,
            state,
          }),
        );
      } catch (err) {
        logFailure(err);
      }
    }
    return outcome;
  }

  /**
   * Reads the latest send with its address for SSE hydration.
   * Consumption means valid; attempts at the limit mean locked.
   */
  static async latestForSession(
    db: Db,
    sessionId: string,
  ): Promise<{
    id: string;
    address: string;
    state: EmailState;
    verificationState: VerificationState;
    resendInSeconds: number;
  } | null> {
    try {
      const [row] = await db
        .select({
          id: emails.id,
          address: emailAddresses.address,
          state: emails.state,
          createdAt: emails.createdAt,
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
        resendInSeconds: EmailDelivery.resendInSeconds(
          row.createdAt,
          row.state,
        ),
        verificationState: row.consumedAt
          ? "valid"
          : row.attempts >= VERIFICATION_MAX_ATTEMPTS
            ? "locked"
            : "idle",
      };
    } catch (err) {
      throw databaseError("email-delivery.latest-for-session", err);
    }
  }
}
