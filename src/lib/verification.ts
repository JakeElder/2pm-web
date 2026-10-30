import { createHash, randomInt, timingSafeEqual } from "node:crypto";

import { and, desc, eq, inArray } from "drizzle-orm";

import type { Db } from "./db";
import { emailAddresses, emails, verificationEmails } from "./db/schema";
import { Email } from "./email";
import { EmailDelivery } from "./email-delivery";
import { AppError, databaseError, ErrorCode } from "./errors";
import { defaultLocale, type Locale } from "./i18n/messages";
import { VERIFICATION_MAX_ATTEMPTS, type VerificationResult } from "./schemas";

export class Verification {
  static readonly CODE_TTL_MS = 10 * 60 * 1000;

  static hashCode(code: string): string {
    return createHash("sha256").update(code).digest("hex");
  }

  static async requestCode(
    db: Db,
    sessionId: string,
    address: string,
    locale: Locale = defaultLocale,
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
        `2pm-web:verification:${email.id}`,
        locale,
      );
    } catch (err) {
      try {
        await db
          .update(emails)
          .set({ state: "failed" })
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
    await EmailDelivery.recordEvent(db, email.id, "sent", new Date());
    return { emailId: email.id };
  }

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
