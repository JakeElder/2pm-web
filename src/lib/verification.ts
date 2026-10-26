import { createHash, randomInt } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "./db";
import { emailAddresses, emails, verificationEmails } from "./db/schema";
import { Email } from "./email";
import { AppError, ErrorCode } from "./errors";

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
   * alive on conflict), then one emails send row plus its verification
   * mechanics row. The send row carries the state: submitted at insert,
   * sending once the producer accepts, failed if the send throws - a
   * failed row stays as audit, it is never deleted.
   *
   * @param db - database handle (injected so tests stay db-free)
   * @returns the send row id (the webhook tag's id segment)
   * @throws if the producer send fails
   */
  static async requestCode(
    db: Db,
    sessionId: string,
    address: string,
  ): Promise<{ emailId: string }> {
    const [emailAddress] = await db
      .insert(emailAddresses)
      .values({ sessionId, address })
      .onConflictDoUpdate({
        target: [emailAddresses.sessionId, emailAddresses.address],
        set: { address },
      })
      .returning();

    const [email] = await db
      .insert(emails)
      .values({ addressId: emailAddress.id, kind: "verification" })
      .returning();

    const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
    await db.insert(verificationEmails).values({
      emailId: email.id,
      codeHash: Verification.hashCode(code),
      expiresAt: new Date(Date.now() + Verification.CODE_TTL_MS),
    });

    try {
      await Email.sendVerificationCode(
        address,
        code,
        // the webhook correlation tag: origin:scope:id, id minted above
        `2pm-web:verification:${email.id}`,
      );
    } catch (err) {
      // rank-guarded like the webhook writer: a terminal webhook landing
      // first is never regressed by this synchronous transition
      try {
        await db
          .update(emails)
          .set({ state: "failed", stateAt: new Date() })
          .where(
            and(
              eq(emails.id, email.id),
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
    await db
      .update(emails)
      .set({ state: "sending", stateAt: new Date() })
      .where(and(eq(emails.id, email.id), eq(emails.state, "submitted")));
    return { emailId: email.id };
  }
}
