import { eq, type InferSelectModel as Row } from "drizzle-orm";
import { validate as isUuid } from "uuid";

import type { Db } from "./db";
import { sessions } from "./db/schema";
import { databaseError } from "./errors";
import { defaultLocale, type Locale } from "./i18n/messages";

export type SessionRow = Row<typeof sessions>;
export type SessionVariables = { sessionId?: string };

/** The lifecycle branch selected for a presented session cookie. */
export type SessionDecision =
  | { kind: "mint" }
  | { kind: "adopt"; id: string }
  | { kind: "reuse"; id: string };

/** Resolves per-request sessions. Email endpoints create durable rows; page
 * middleware only propagates the presented cookie without database work.
 * The static-only namespace favors cohesion over tree-shaking at this size. */
export class Session {
  static readonly COOKIE = "2pm_session_id";

  static readonly TTL_MS = 30 * 24 * 60 * 60 * 1000;

  /** Absent or malformed cookies mint; unknown valid ids adopt; live rows reuse;
   * expired rows mint. An expired id is never resurrected once sessions carry
   * identity, so expiry forces a clean break. */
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

  static async getLocale(db: Db, id: string): Promise<Locale> {
    try {
      const [row] = await db
        .select({ locale: sessions.locale })
        .from(sessions)
        .where(eq(sessions.id, id));
      return row?.locale ?? defaultLocale;
    } catch (err) {
      throw databaseError("session.get_locale", err);
    }
  }

  /** Inserts a session and returns its id. Concurrent adopts of one presented id
   * resolve identically, so an insert conflict needs no retry. */
  static async insert(
    db: Db,
    values: { id?: string; expiresAt: Date; locale?: Locale },
  ): Promise<string> {
    if (values.id) {
      await db
        .insert(sessions)
        .values({
          id: values.id,
          expiresAt: values.expiresAt,
          locale: values.locale,
        })
        .onConflictDoNothing();
      return values.id;
    }
    const [minted] = await db
      .insert(sessions)
      .values({ expiresAt: values.expiresAt, locale: values.locale })
      .returning();
    return minted.id;
  }

  static async setLocale(db: Db, id: string, locale: Locale): Promise<void> {
    try {
      await db.update(sessions).set({ locale }).where(eq(sessions.id, id));
    } catch (err) {
      throw databaseError("session.set_locale", err);
    }
  }

  /** Resolves the live session id and stored locale, inserting a row when needed.
   * @throws On database failure; an outage never silently mints a new session. */
  static async ensure(
    db: Db,
    presented: string | undefined,
    initialLocale?: Locale,
  ): Promise<{ id: string; locale: Locale }> {
    try {
      const existing =
        presented && isUuid(presented)
          ? await Session.retrieve(db, presented)
          : null;
      const decision = Session.decide(presented, existing);
      if (existing && decision.kind === "reuse") {
        const locale = initialLocale ?? existing.locale;
        if (locale !== existing.locale) {
          await Session.setLocale(db, decision.id, locale);
        }
        return { id: decision.id, locale };
      }
      const expiresAt = new Date(Date.now() + Session.TTL_MS);
      const id = await Session.insert(db, {
        id: decision.kind === "adopt" ? decision.id : undefined,
        expiresAt,
        locale: initialLocale,
      });
      return { id, locale: initialLocale ?? defaultLocale };
    } catch (err) {
      throw databaseError("session.ensure", err);
    }
  }
}
