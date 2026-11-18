import { defaultLocale, type Locale, messages } from "./messages";
import { getLocale } from "./request";

const table = (locale: Locale): Record<string, string> =>
  messages[locale] as Record<string, string>;

export const t = (key: string, locale: Locale = getLocale()): string =>
  table(locale)[key] ?? table(defaultLocale)[key] ?? key;

export const tParams = (
  key: string,
  params: Record<string, string | number>,
  locale: Locale = getLocale(),
): string =>
  t(key, locale).replace(/\{\{(\w+)\}\}/g, (_, name) =>
    params[name] === undefined ? `{{${name}}}` : String(params[name]),
  );
