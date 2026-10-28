import { eq, type InferSelectModel as Row } from "drizzle-orm";
import { validate as isUuid } from "uuid";

import type { Db } from "./db";
import { sessions } from "./db/schema";
import { databaseError } from "./errors";

export type SessionRow = Row<typeof sessions>;
export type SessionVariables = { sessionId: string };

export type SessionDecision =
  | { kind: "mint" }
  | { kind: "adopt"; id: string }
  | { kind: "reuse"; id: string };

export class Session {
  static readonly COOKIE = "2pm_session_id";
  static readonly TTL_MS = 30 * 24 * 60 * 60 * 1000;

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
    try {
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
    } catch (err) {
      throw databaseError("session.ensure", err);
    }
  }
}
