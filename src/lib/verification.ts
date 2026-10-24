import { createHash, randomInt } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "./db";
import { emails, verificationCodes } from "./db/schema";
import { Email } from "./email";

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
   * Upserts the email row (the no-op set keeps RETURNING alive on
   * conflict), supersedes any outstanding code, stores only the hash,
   * then sends. A failed send deletes the code row - never leave a code
   * outstanding that no inbox received.
   *
   * @param db - database handle (injected so tests stay db-free)
   * @throws if the producer send fails
   */
  static async requestCode(db: Db, address: string): Promise<void> {
    const [email] = await db
      .insert(emails)
      .values({ address })
      .onConflictDoUpdate({ target: emails.address, set: { address } })
      .returning();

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
      await db
        .delete(verificationCodes)
        .where(eq(verificationCodes.id, row.id));
      throw err;
    }
  }
}
