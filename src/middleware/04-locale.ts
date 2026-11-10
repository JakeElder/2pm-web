import type { MiddlewareHandler } from "hono";
import { generateCookie } from "hono/cookie";
import type { LanguageVariables } from "hono/language";

import { config } from "../lib/config";
import { appDb } from "../lib/db";
import { LOCALE_COOKIE } from "../lib/i18n/detector";
import { type Locale, locales } from "../lib/i18n/messages";
import { runWithLocale } from "../lib/i18n/request";
import { Session, type SessionVariables } from "../lib/session";
import {
  ensureRequestSession,
  withSessionCookie,
} from "../lib/session-endpoint";

const LOCALE_QUERY = "lang";
const LOCALE_MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

const locale: MiddlewareHandler<{
  Variables: SessionVariables & LanguageVariables;
}> = async (c, next) => {
  const selected = c.req.query(LOCALE_QUERY);
  if (locales.includes(selected as Locale)) {
    const session = await ensureRequestSession(
      c.req.raw,
      selected as Locale,
    );
    await Session.setLocale(appDb, session.id, selected as Locale);
    const url = new URL(c.req.url);
    url.searchParams.delete(LOCALE_QUERY);
    const redirect = c.redirect(`${url.pathname}${url.search}`, 303);
    const headers = new Headers(redirect.headers);
    headers.append(
      "set-cookie",
      generateCookie(LOCALE_COOKIE, selected as Locale, {
        httpOnly: true,
        sameSite: "Lax",
        secure: config.COOKIE_SECURE,
        path: "/",
        maxAge: LOCALE_MAX_AGE_SECONDS,
      }),
    );
    c.res = withSessionCookie(
      new Response(redirect.body, {
        status: redirect.status,
        statusText: redirect.statusText,
        headers,
      }),
      session.setCookie,
    );
    return;
  }

  await runWithLocale(c.get("language") as Locale, next);
};

export { LOCALE_COOKIE };
export default () => locale;
