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

  test("provides labeled options for every package flag", () => {
    expect(languageOptions).toHaveLength(flagCatalog.flags.length);
    expect(new Set(languageOptions.map((option) => option.slug)).size).toBe(
      languageOptions.length,
    );
    for (const option of languageOptions) {
      expect(locales).toContain(option.locale);
      expect(option.locale).toBe(countryLocale(option.country) ?? "en");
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

  test("provides complete catalogs with matching template variables", () => {
    expect(flagCatalog.flags).toHaveLength(200);
    const messageKeys = Object.keys(messages.en).sort() as Array<
      keyof typeof messages.en
    >;
    const templateVariables = (value: unknown) =>
      [...String(value).matchAll(/\{\{(\w+)\}\}/g)]
        .map((match) => match[1])
        .sort();
    for (const locale of locales) {
      expect(Object.keys(messages[locale]).sort()).toEqual(messageKeys);
      for (const key of messageKeys) {
        expect(templateVariables(messages[locale][key])).toEqual(
          templateVariables(messages.en[key]),
        );
      }
    }
  });

  test("keeps GitHub action terminology in English", () => {
    for (const locale of locales) {
      expect(messages[locale]["get-involved.build.p2-star"]).toBe("star");
      expect(messages[locale]["get-involved.build.p2-follow"]).toBe("follow");
      expect(messages[locale]["get-involved.build.p2-fork"]).toBe("fork");
    }
  });
});
