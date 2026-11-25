import countryLocalesJson from "./country-locales.json" with { type: "json" };
import ar from "./messages/ar.json";
import bn from "./messages/bn.json";
import da from "./messages/da.json";
import de from "./messages/de.json";
import en from "./messages/en.json";
import es from "./messages/es.json";
import fi from "./messages/fi.json";
import fr from "./messages/fr.json";
import hi from "./messages/hi.json";
import id from "./messages/id.json";
import it from "./messages/it.json";
import ja from "./messages/ja.json";
import ko from "./messages/ko.json";
import ms from "./messages/ms.json";
import nl from "./messages/nl.json";
import no from "./messages/no.json";
import pl from "./messages/pl.json";
import pt from "./messages/pt.json";
import ru from "./messages/ru.json";
import sv from "./messages/sv.json";
import th from "./messages/th.json";
import tr from "./messages/tr.json";
import vi from "./messages/vi.json";
import zh from "./messages/zh.json";

export const locales = [
  "en",
  "th",
  "fr",
  "ja",
  "ar",
  "de",
  "es",
  "it",
  "pt",
  "nl",
  "ko",
  "zh",
  "vi",
  "id",
  "ms",
  "hi",
  "bn",
  "ru",
  "tr",
  "pl",
  "sv",
  "da",
  "no",
  "fi",
] as const;
export type Locale = (typeof locales)[number];
export type Messages = typeof en;

export const defaultLocale: Locale = "en";
export const countryLocales = countryLocalesJson as Record<string, string>;

const localeLanguage = (locale: string): string => locale.split("-")[0]!;

// The table carries full BCP 47 tags; 2pm catalogs are base-language keyed,
// so a country resolves only when its language has a catalog.
export const countryLocale = (country: string): Locale | undefined => {
  const tag = countryLocales[country.toLowerCase()];
  if (!tag) {
    return undefined;
  }
  const base = localeLanguage(tag);
  return (locales as readonly string[]).includes(base)
    ? (base as Locale)
    : undefined;
};

export const messages = {
  en,
  th,
  fr,
  ja,
  ar,
  de,
  es,
  it,
  pt,
  nl,
  ko,
  zh,
  vi,
  id,
  ms,
  hi,
  bn,
  ru,
  tr,
  pl,
  sv,
  da,
  no,
  fi,
} satisfies Record<Locale, Partial<Messages>> & { en: Messages };
