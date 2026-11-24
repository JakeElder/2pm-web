import { languageDetector } from "hono/language";

import { countryLocale, defaultLocale, type Locale, locales } from "./messages";

export const LOCALE_COOKIE = "2pm_locale";

export const detectLocale = languageDetector({
  supportedLanguages: [...locales],
  fallbackLanguage: defaultLocale,
  order: ["cookie", "header"],
  lookupCookie: LOCALE_COOKIE,
  caches: false,
});

// Query selections arrive as either a locale tag or a bare country code.
export const localeFromCountry = (value: string): Locale | undefined =>
  (locales as readonly string[]).includes(value)
    ? (value as Locale)
    : countryLocale(value);
