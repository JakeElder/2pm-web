import { eq, type InferSelectModel as Row } from "drizzle-orm";
import { validate as isUuid } from "uuid";

import type { Db } from "./db";
import { sessions } from "./db/schema";
import { databaseError } from "./errors";
import { defaultLocale, type Locale } from "./i18n/messages";

export type SessionRow = Row<typeof sessions>;
export type SessionVariables = { sessionId?: string };

/** The per-request resolution produced by {@link Session.decide}. */
export type SessionDecision =
  | { kind: "mint" }
  | { kind: "adopt"; id: string }
  | { kind: "reuse"; id: string };

/**
 * Per-request session lifecycle: mint, adopt, or reuse.
 *
 * Email endpoints create durable sessions through {@link Session.ensure}.
 * Page middleware only propagates the presented cookie without database work.
 * Static-only namespace - cohesion over tree-shaking at this size.
 */
export class Session {
  /** Cookie carrying the session id. */
  static readonly COOKIE = "2pm_session_id";

  /** Session lifetime; also the cookie's Max-Age. */
  static readonly TTL_MS = 30 * 24 * 60 * 60 * 1000;

  /**
   * Maps a presented cookie value plus its db lookup to a resolution.
   *
   * Branch table: absent or malformed -> mint; well-formed but unknown ->
   * adopt; known and live -> reuse; known but expired -> mint. An expired
   * id is never resurrected: once sessions carry identity, expiry must
   * force a clean break.
   *
   * @param existing - the db row for the presented id, when found
   * @param now - clock override for tests
   */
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

  /**
   * Loads the session row for an id.
   *
   * @returns the row, or null when the id is unknown
   */
  static async retrieve(db: Db, id: string): Promise<SessionRow | null> {
    const [row] = await db.select().from(sessions).where(eq(sessions.id, id));
    return row ?? null;
  }

  /** Returns the durable locale used by session-scoped messages. */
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

  /**
   * Inserts a session row and returns its id.
   *
   * Adopt races on the same presented id resolve identically, so a lost
   * insert conflict needs no retry.
   *
   * @param values.id - presented id to adopt; omit to mint db-side (uuidv7)
   * @param values.locale - initial browser locale; omit for the database default
   */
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

  /** Persists the locale used by future session-scoped messages. */
  static async setLocale(db: Db, id: string, locale: Locale): Promise<void> {
    try {
      await db.update(sessions).set({ locale }).where(eq(sessions.id, id));
    } catch (err) {
      throw databaseError("session.set_locale", err);
    }
  }

  /**
   * Resolves the session id for a request, inserting a row when needed.
   *
   * @param db - database handle (injected so tests stay db-free)
   * @param presented - raw cookie value, if any
   * @param initialLocale - detected locale for a newly inserted session
   * @returns the live session id and the locale stored for it
   * @throws on database failure - never silently mints over an outage
   */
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
        return { id: decision.id, locale: existing.locale };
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
