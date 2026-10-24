import { eq, type InferSelectModel as Row } from "drizzle-orm";
import type { BunSQLDatabase } from "drizzle-orm/bun-sql";
import { validate as isUuid } from "uuid";
import { sessions } from "./db/schema";
import type * as schema from "./db/schema";

export type Db = BunSQLDatabase<typeof schema>;
export type SessionRow = Row<typeof sessions>;
export type SessionVariables = { sessionId: string };

export type SessionDecision =
  | { kind: "mint" }
  | { kind: "adopt"; id: string }
  | { kind: "reuse"; id: string };

// Static-only namespace - cohesion over tree-shaking at this size.
export class Session {
  static readonly COOKIE = "2pm_session_id";
  static readonly TTL_MS = 30 * 24 * 60 * 60 * 1000;

  // Branch table: absent or malformed -> mint; well-formed but unknown ->
  // adopt (a replayed cookie keeps its id); known and live -> reuse; known
  // but expired -> mint. An expired id is never resurrected: once sessions
  // carry identity, expiry must force a clean break.
  static decide(
    presented: string | undefined,
    existing: { expiresAt: Date } | null,
    now: Date = new Date(),
  ): SessionDecision {
    if (!presented || !isUuid(presented)) {
      return { kind: "mint" };
    }
    if (!existing) {
      return { kind: "adopt", id: presented };
    }
    if (existing.expiresAt > now) {
      return { kind: "reuse", id: presented };
    }
    return { kind: "mint" };
  }

  static async retrieve(db: Db, id: string): Promise<SessionRow | null> {
    const [row] = await db.select().from(sessions).where(eq(sessions.id, id));
    return row ?? null;
  }

  // Adopt races on the same presented id resolve identically, so a lost
  // insert conflict needs no retry.
  static async insert(
    db: Db,
    values: { id?: string; expiresAt: Date },
  ): Promise<string> {
    if (values.id) {
      await db
        .insert(sessions)
        .values({ id: values.id, expiresAt: values.expiresAt })
        .onConflictDoNothing();
      return values.id;
    }
    const [minted] = await db
      .insert(sessions)
      .values({ expiresAt: values.expiresAt })
      .returning();
    return minted.id;
  }

  static async ensure(
    db: Db,
    presented: string | undefined,
  ): Promise<{ id: string }> {
    const existing =
      presented && isUuid(presented)
        ? await Session.retrieve(db, presented)
        : null;
    const decision = Session.decide(presented, existing);
    if (decision.kind === "reuse") {
      return { id: decision.id };
    }
    const expiresAt = new Date(Date.now() + Session.TTL_MS);
    const id = await Session.insert(db, {
      id: decision.kind === "adopt" ? decision.id : undefined,
      expiresAt,
    });
    return { id };
  }
}
