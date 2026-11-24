import { existsSync } from "node:fs";

import { describe, expect, test } from "bun:test";
import flagCatalog from "pixel-flags/flags.json" with { type: "json" };

import {
  emblematicOption,
  languageOptions,
  localeCountry,
} from "../src/lib/i18n/locale-options";
import { countryLocale, locales, messages } from "../src/lib/i18n/messages";

const flagPath = (slug: string) =>
  `../node_modules/pixel-flags/svg/${slug}.svg`;

describe("language selector locales", () => {
  test("aligns every supported locale with a selector option", () => {
    expect(locales).toEqual([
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
    ]);
    for (const locale of locales) {
      expect(emblematicOption(locale)).toBeDefined();
    }
  });

  test("derives the emblem country for every locale", () => {
    expect(localeCountry("en")).toBe("gb");
    expect(localeCountry("ar")).toBe("sa");
    expect(localeCountry("ja")).toBe("jp");
    expect(localeCountry("ko")).toBe("kr");
    expect(localeCountry("zh")).toBe("cn");
    expect(localeCountry("sv")).toBe("se");
    expect(localeCountry("da")).toBe("dk");
    expect(localeCountry("vi")).toBe("vn");
    expect(localeCountry("ms")).toBe("my");
    expect(localeCountry("hi")).toBe("in");
    expect(localeCountry("bn")).toBe("bd");
  });

  test("provides labeled options for every cataloged country", () => {
    expect(languageOptions).toHaveLength(141);
    expect(new Set(languageOptions.map((option) => option.slug)).size).toBe(
      languageOptions.length,
    );
    for (const option of languageOptions) {
      expect(locales).toContain(option.locale);
      expect(countryLocale(option.country)).toBe(option.locale);
      expect(option.nativeName).toBeTruthy();
      expect(option.englishName).toBeTruthy();
      expect(option.countryName).toBeTruthy();
      expect(
        existsSync(new URL(flagPath(option.flagSlug), import.meta.url)),
      ).toBe(true);
    }
  });

  test("flags exactly one emblematic row per locale", () => {
    for (const locale of locales) {
      expect(
        languageOptions.filter(
          (option) => option.emblematic && option.locale === locale,
        ),
      ).toHaveLength(1);
    }
  });

  test("provides complete catalogs for the package flags", () => {
    expect(flagCatalog.flags).toHaveLength(200);
    const messageKeys = Object.keys(messages.en).sort();
    for (const locale of locales) {
      expect(Object.keys(messages[locale]).sort()).toEqual(messageKeys);
    }
  });
});
