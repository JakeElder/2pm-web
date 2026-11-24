import type { MiddlewareHandler } from "hono";
import { generateCookie, getCookie } from "hono/cookie";
import type { LanguageVariables } from "hono/language";

import { config } from "../lib/config";
import { LOCALE_COOKIE, localeFromCountry } from "../lib/i18n/detector";
import { countryLocale, type Locale } from "../lib/i18n/messages";
import { runWithCountry, runWithLocale } from "../lib/i18n/request";
import type { SessionVariables } from "../lib/session";
import {
  ensureRequestSession,
  withSessionCookie,
} from "../lib/session-endpoint";

const LOCALE_QUERY = "lang";
const COUNTRY_QUERY = "country";
const LOCALE_MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

// The pair is presentation state: country must resolve to the locale it is
// persisted with, otherwise the emblem carries the selection alone.
const pairCountry = (
  country: string | undefined,
  locale: Locale,
): string | undefined =>
  country && countryLocale(country) === locale
    ? country.toLowerCase()
    : undefined;

const locale: MiddlewareHandler<{
  Variables: SessionVariables & LanguageVariables;
}> = async (c, next) => {
  const selected = localeFromCountry(c.req.query(LOCALE_QUERY) ?? "");
  if (selected) {
    const country = pairCountry(
      c.req.query(COUNTRY_QUERY) ?? undefined,
      selected,
    );
    const session = await ensureRequestSession(c.req.raw, selected);
    const url = new URL(c.req.url);
    url.searchParams.delete(LOCALE_QUERY);
    url.searchParams.delete(COUNTRY_QUERY);
    const redirect = c.redirect(`${url.pathname}${url.search}`, 303);
    const headers = new Headers(redirect.headers);
    headers.append(
      "set-cookie",
      generateCookie(LOCALE_COOKIE, selected, {
        httpOnly: true,
        sameSite: "Lax",
        secure: config.COOKIE_SECURE,
        path: "/",
        maxAge: LOCALE_MAX_AGE_SECONDS,
      }),
    );
    headers.append(
      "set-cookie",
      generateCookie(COUNTRY_COOKIE, country ?? "", {
        httpOnly: true,
        sameSite: "Lax",
        secure: config.COOKIE_SECURE,
        path: "/",
        maxAge: country ? LOCALE_MAX_AGE_SECONDS : 0,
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

  const locale = c.get("language") as Locale;

  const presented = getCookie(c, COUNTRY_COOKIE);
  const country = pairCountry(presented, locale);
  await runWithCountry(country, () => runWithLocale(locale, next));
  // A stale pair is cleared once; after the cookie is gone requests stop
  // writing anything.
  if (presented && !country) {
    c.res.headers.append(
      "set-cookie",
      generateCookie(COUNTRY_COOKIE, "", {
        httpOnly: true,
        sameSite: "Lax",
        secure: config.COOKIE_SECURE,
        path: "/",
        maxAge: 0,
      }),
    );
  }
};

export const COUNTRY_COOKIE = "2pm_country";
export { LOCALE_COOKIE };
export default () => locale;
