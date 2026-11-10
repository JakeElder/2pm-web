import { existsSync } from "node:fs";

import { describe, expect, test } from "bun:test";

import { defaultLanguages } from "../src/components/ui/LanguageSelector";
import { locales, messages } from "../src/lib/i18n/messages";

describe("language selector locales", () => {
  test("has 24 aligned selector and locale options", () => {
    expect(defaultLanguages).toHaveLength(24);
    expect(locales).toHaveLength(24);
    expect(defaultLanguages.map((language) => language.code).sort()).toEqual(
      [...locales].sort(),
    );
    expect(
      new Set(defaultLanguages.map((language) => language.flag)).size,
    ).toBe(24);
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
