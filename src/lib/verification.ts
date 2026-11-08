import { createHash, randomInt, timingSafeEqual } from "node:crypto";

import { and, desc, eq, inArray, sql } from "drizzle-orm";

import type { Db } from "./db";
import { emailAddresses, emails, verificationEmails } from "./db/schema";
import { Email } from "./email";
import { EmailDelivery } from "./email-delivery";
import { AppError, databaseError, ErrorCode } from "./errors";
import { defaultLocale, type Locale } from "./i18n/messages";
import { VERIFICATION_MAX_ATTEMPTS, type VerificationResult } from "./schemas";

/** Email verification codes: minted here, stored hashed, delivered by Email. */
export class Verification {
  /** Code validity window; matches the expiry copy in the email template. */
  static readonly CODE_TTL_MS = 10 * 60 * 1000;

  /** sha-256 hex of a plaintext code - codes are credentials, never stored raw. */
  static hashCode(code: string): string {
    return createHash("sha256").update(code).digest("hex");
  }

  /**
   * Issues a fresh code for an address and emails it.
   *
   * Upserts the address row for the session (the no-op set keeps RETURNING
   * alive on conflict), the send row, and its verification mechanics row
   * in one statement - one checkout, no transaction held across the mail
   * call. The send row carries the state: submitted at insert, sent once
   * the producer accepts, failed if the send throws - a failed row stays
   * as audit, it is never deleted.
   *
   * @param db - database handle (injected so tests stay db-free)
   * @returns the send row id (the webhook tag's id segment)
   * @throws if the producer send fails
   */
  static async requestCode(
    db: Db,
    sessionId: string,
    address: string,
    locale: Locale = defaultLocale,
  ): Promise<{ emailId: string }> {
    const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
    const expiresAt = new Date(Date.now() + Verification.CODE_TTL_MS);
    const { rows } = await db.execute<{ email_id: string }>(sql`
      WITH address AS (
        INSERT INTO email_addresses (session_id, address)
        VALUES (${sessionId}, ${address})
        ON CONFLICT (session_id, address) DO UPDATE SET address = ${address}
        RETURNING id
      ), send AS (
        INSERT INTO emails (address_id, kind)
        SELECT id, ${"verification"} FROM address
        RETURNING id
      )
      INSERT INTO verification_emails (email_id, code_hash, expires_at)
      SELECT id, ${Verification.hashCode(code)}, ${expiresAt} FROM send
      RETURNING email_id
    `);
    const emailId = rows[0]?.email_id;

    try {
      await Email.sendVerificationCode(
        address,
        code,
        // the webhook correlation tag: origin:kind:id, id minted above
        `2pm-web:verification:${emailId}`,
        locale,
      );
    } catch (err) {
      // rank-guarded like the webhook writer: a terminal webhook landing
      // first is never regressed by this synchronous transition
      try {
        await db
          .update(emails)
          .set({ state: "failed" })
          .where(
            and(
              eq(emails.id, emailId),
              inArray(emails.state, ["submitted", "sending"]),
            ),
          );
      } catch (compensation) {
        if (
          err instanceof AppError &&
          err.code === ErrorCode.MAILER_POST_FAILED
        ) {
          throw new AppError(ErrorCode.MAILER_POST_FAILED, {
            ...err.context,
            compensationCause:
              compensation instanceof Error
                ? compensation.name
                : String(compensation),
          });
        }
      }
      throw err;
    }
    await EmailDelivery.recordEvent(db, emailId, "sent", new Date());
    return { emailId };
  }

  /**
   * Checks only the session's latest code while holding its verification row lock.
   * A valid live code consumes itself and verifies the address atomically;
   * every rejected attempt increments attempts, including expiry and replay.
   *
   * @returns "valid" only when both verification writes commit
   */
  static async checkCode(
    db: Db,
    sessionId: string,
    code: string,
  ): Promise<VerificationResult> {
    try {
      return await db.transaction(async (tx) => {
        const [row] = await tx
          .select({
            id: verificationEmails.id,
            addressId: emailAddresses.id,
            codeHash: verificationEmails.codeHash,
            attempts: verificationEmails.attempts,
            expiresAt: verificationEmails.expiresAt,
            consumedAt: verificationEmails.consumedAt,
          })
          .from(verificationEmails)
          .innerJoin(emails, eq(verificationEmails.emailId, emails.id))
          .innerJoin(emailAddresses, eq(emails.addressId, emailAddresses.id))
          .where(
            and(
              eq(emailAddresses.sessionId, sessionId),
              eq(emails.kind, "verification"),
            ),
          )
          .orderBy(desc(emails.createdAt), desc(emails.id))
          .limit(1)
          .for("update", { of: verificationEmails });
        if (!row) {
          return "incorrect";
        }

        if (row.attempts >= VERIFICATION_MAX_ATTEMPTS) {
          return "locked";
        }

        const expected = Buffer.from(row.codeHash);
        const presented = Buffer.from(Verification.hashCode(code));
        const matches =
          expected.length === presented.length &&
          timingSafeEqual(expected, presented);
        const now = new Date();
        if (!matches || row.consumedAt || row.expiresAt <= now) {
          const attempts = row.attempts + 1;
          await tx
            .update(verificationEmails)
            .set({ attempts })
            .where(eq(verificationEmails.id, row.id));
          return attempts >= VERIFICATION_MAX_ATTEMPTS ? "locked" : "incorrect";
        }

        await tx
          .update(verificationEmails)
          .set({ consumedAt: now })
          .where(eq(verificationEmails.id, row.id));
        await tx
          .update(emailAddresses)
          .set({ verifiedAt: now })
          .where(eq(emailAddresses.id, row.addressId));
        return "valid";
      });
    } catch (err) {
      throw databaseError("verification.check-code", err);
    }
  }
}
