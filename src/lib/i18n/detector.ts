import { languageDetector } from "hono/language";

import { defaultLocale, locales } from "./messages";

export const LOCALE_COOKIE = "2pm_locale";

export const detectLocale = languageDetector({
  supportedLanguages: [...locales],
  fallbackLanguage: defaultLocale,
  order: ["cookie", "header"],
  lookupCookie: LOCALE_COOKIE,
  caches: false,
});
