import { createHash, randomInt } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "./db";
import { emails, verificationCodes } from "./db/schema";
import { Email } from "./email";

export class Verification {
  static readonly CODE_TTL_MS = 10 * 60 * 1000;

  static hashCode(code: string): string {
    return createHash("sha256").update(code).digest("hex");
  }

  // Upsert keyed on the unique address - the no-op set keeps RETURNING
  // alive on conflict so this stays one round trip.
  static async requestCode(db: Db, address: string): Promise<void> {
    const [email] = await db
      .insert(emails)
      .values({ address })
      .onConflictDoUpdate({ target: emails.address, set: { address } })
      .returning();

    // a new request supersedes any outstanding code for this address
    await db
      .update(verificationCodes)
      .set({ consumedAt: new Date() })
      .where(
        and(
          eq(verificationCodes.emailId, email.id),
          isNull(verificationCodes.consumedAt),
        ),
      );

    const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
    const [row] = await db
      .insert(verificationCodes)
      .values({
        emailId: email.id,
        codeHash: Verification.hashCode(code),
        expiresAt: new Date(Date.now() + Verification.CODE_TTL_MS),
      })
      .returning();

    try {
      await Email.sendVerificationCode(address, code);
    } catch (err) {
      // never leave a code outstanding that no inbox received
      await db
        .delete(verificationCodes)
        .where(eq(verificationCodes.id, row.id));
      throw err;
    }
  }
}
