import flagCatalog from "pixel-flags/flags.json" with { type: "json" };

import { countryLocale, countryLocales, type Locale } from "./messages";

// The picker identity is the locale; the flag is derived decoration. Brand
// taste over CLDR likely-subtag regions lives here and nowhere else.
const emblemRegionOverrides: Partial<Record<string, string>> = {
  en: "gb",
  ar: "sa",
};

const capitalize = (value: string) =>
  value.charAt(0).toUpperCase() + value.slice(1);

const localeLanguage = (locale: string): string => locale.split("-")[0]!;

export type LocaleNames = {
  nativeName: string;
  englishName: string;
};

export const getLocaleNames = (locale: Locale): LocaleNames => {
  const language = localeLanguage(locale);
  try {
    const native = new Intl.DisplayNames([language], {
      type: "language",
    }).of(language);
    const english = new Intl.DisplayNames(["en"], { type: "language" }).of(
      language,
    );
    if (native && english && native !== language) {
      return {
        nativeName: capitalize(native),
        englishName: capitalize(english),
      };
    }
  } catch {
    // fall through to the tag itself
  }
  return {
    nativeName: capitalize(language),
    englishName: capitalize(language),
  };
};

// The country whose flag represents a locale: the tag's own region when the
// tag carries one, else the (possibly overridden) CLDR likely subtag region.
export const localeCountry = (locale: Locale): string => {
  const region = locale.split("-")[1]?.toLowerCase();
  if (region && countryLocales[region] === locale) {
    return region;
  }
  const language = localeLanguage(locale);
  const likely =
    emblemRegionOverrides[language] ??
    (() => {
      try {
        return new Intl.Locale(language).maximize().region?.toLowerCase();
      } catch {
        return undefined;
      }
    })();
  if (likely && countryLocales[likely] === locale) {
    return likely;
  }
  const members = Object.entries(countryLocales)
    .filter(([, tag]) => localeLanguage(tag) === locale)
    .map(([country]) => country)
    .sort();
  return members[0] ?? "gb";
};

export type LocaleOption = {
  locale: Locale;
  country: string;
  slug: string;
  countryName: string;
  nativeName: string;
  englishName: string;
  flagSlug: string;
  emblematic: boolean;
};

// Serialized into the client props by the server pages; the selector never
// calls Intl on the client, so hydration cannot drift across ICU builds.
export const languageOptions: LocaleOption[] = flagCatalog.flags.flatMap(
  ({ code, name, slug }) => {
    const country = (code ?? slug).toLowerCase();
    const locale = countryLocale(country);
    if (!locale) {
      return [];
    }
    const names = getLocaleNames(locale);
    return [
      {
        locale,
        country,
        slug,
        countryName: name,
        nativeName: names.nativeName,
        englishName: names.englishName,
        flagSlug: slug,
        emblematic: localeCountry(locale) === country,
      },
    ];
  },
);

// The one row per locale that carries the selected state in the trigger.
export const emblematicOption = (locale: Locale): LocaleOption | undefined =>
  languageOptions.find(
    (option) => option.emblematic && option.locale === locale,
  ) ?? languageOptions.find((option) => option.locale === locale);
