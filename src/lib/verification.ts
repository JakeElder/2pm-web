import { createHash, randomInt } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "./db";
import { emailAddresses, emails, verificationEmails } from "./db/schema";
import { Email } from "./email";

export class Verification {
  static readonly CODE_TTL_MS = 10 * 60 * 1000;

  static hashCode(code: string): string {
    return createHash("sha256").update(code).digest("hex");
  }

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
        `2pm-web:verification:${email.id}`,
      );
    } catch (err) {
      await db
        .update(emails)
        .set({ state: "failed", stateAt: new Date() })
        .where(
          and(
            eq(emails.id, email.id),
            inArray(emails.state, ["submitted", "sending"]),
          ),
        );
      throw err;
    }
    await db
      .update(emails)
      .set({ state: "sending", stateAt: new Date() })
      .where(and(eq(emails.id, email.id), eq(emails.state, "submitted")));
    return { emailId: email.id };
  }
}
