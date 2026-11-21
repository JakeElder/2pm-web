import { existsSync } from "node:fs";

import { describe, expect, test } from "bun:test";

import { defaultLanguages } from "../src/components/ui/LanguageSelector";
import { locales, messages } from "../src/lib/i18n/messages";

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
    expect(defaultLanguages.map((language) => language.code)).toEqual(
      expect.arrayContaining(locales),
    );
    expect(
      new Set(defaultLanguages.map((language) => language.flag)).size,
    ).toBe(defaultLanguages.length);
  });

  test("provides complete catalogs and local flags", () => {
    const messageKeys = Object.keys(messages.en).sort();
    for (const locale of locales) {
      expect(Object.keys(messages[locale]).sort()).toEqual(messageKeys);
    }

    for (const language of defaultLanguages) {
      expect(
        existsSync(new URL(`../public${language.flag}`, import.meta.url)),
      ).toBe(true);
    }
  });
});
