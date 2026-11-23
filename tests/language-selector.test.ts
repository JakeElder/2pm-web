import { existsSync } from "node:fs";

import { describe, expect, test } from "bun:test";
import flagCatalog from "pixel-flags/flags.json" with { type: "json" };

import { getLanguageNames } from "../src/components/ui/LanguageSelector/languageNames";
import { locales, messages } from "../src/lib/i18n/messages";

const localeBySlug: Record<string, string> = {
  "gb-united-kingdom": "en",
  "th-thailand": "th",
  "fr-france": "fr",
  "jp-japan": "ja",
  "sa-saudi-arabia": "ar",
  "de-germany": "de",
  "es-spain": "es",
  "it-italy": "it",
  "pt-portugal": "pt",
  "nl-netherlands": "nl",
  "kr-south-korea": "ko",
  "cn-china": "zh",
  "vn-vietnam": "vi",
  "id-indonesia": "id",
  "my-malaysia": "ms",
  "in-india": "hi",
  "bd-bangladesh": "bn",
  "ru-russia": "ru",
  "tr-turkey": "tr",
  "pl-poland": "pl",
  "se-sweden": "sv",
  "dk-denmark": "da",
  "no-norway": "no",
  "fi-finland": "fi",
};

const flags = flagCatalog.flags.map(({ code, slug }) => ({
  code: localeBySlug[slug] ?? code ?? slug,
  flag: `../node_modules/pixel-flags/svg/${slug}.svg`,
}));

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
      expect(flags.some((flag) => flag.code === locale)).toBe(true);
    }
    expect(new Set(flags.map((flag) => flag.flag)).size).toBe(flags.length);
  });

  test("provides native and English language labels for every flag", () => {
    for (const { code, slug } of flagCatalog.flags) {
      const names = getLanguageNames(code, slug);
      expect(names.nativeName).toBeTruthy();
      expect(names.englishName).toBeTruthy();
    }
    expect(getLanguageNames("jp", "jp-japan")).toEqual({
      nativeName: "日本語",
      englishName: "Japanese",
    });
    expect(getLanguageNames("sa", "sa-saudi-arabia")).toEqual({
      nativeName: "العربية",
      englishName: "Arabic",
    });
  });

  test("provides complete catalogs and package flags", () => {
    expect(flags).toHaveLength(200);
    const messageKeys = Object.keys(messages.en).sort();
    for (const locale of locales) {
      expect(Object.keys(messages[locale]).sort()).toEqual(messageKeys);
    }

    for (const language of flags) {
      expect(existsSync(new URL(language.flag, import.meta.url))).toBe(true);
    }
  });
});
