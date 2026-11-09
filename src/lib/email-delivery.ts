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
import { databaseError } from "./errors";
import { VERIFICATION_MAX_ATTEMPTS, type VerificationState } from "./schemas";

/** The pg channel carrying { sessionId, emailId, state } on applied transitions. */
export const EMAIL_STATUS_CHANNEL = "email_status";

/** Send lifecycle transitions and session snapshots for SSE hydration. */
export class EmailDelivery {
  /**
   * Applies a delivery transition and terminal pg_notify in one statement. The rank
   * predicate is atomic; a stale or unknown id performs no transition.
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
    try {
      const result = await db.execute<{ outcome: "applied" | "stale" | "unknown" }>(sql`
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
        ), notification AS (
          SELECT CASE WHEN ${state} IN (${terminalStates})
            AND ${config.EMAIL_EVENTS_PG_NOTIFY}
            THEN pg_notify(${EMAIL_STATUS_CHANNEL}::text, json_build_object(
              'sessionId', transition.session_id,
              'emailId', ${id}::text,
              'state', ${state}::text
            )::text)
            ELSE NULL
          END FROM transition
        )
        SELECT CASE
          WHEN EXISTS (SELECT 1 FROM transition)
            THEN (SELECT 'applied' FROM notification)
          WHEN EXISTS (SELECT 1 FROM existing) THEN 'stale'
          ELSE 'unknown'
        END AS outcome
      `);
      return result.rows[0]?.outcome ?? "unknown";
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
