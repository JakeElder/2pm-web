"use client";

import type { Locale } from "../../lib/i18n/messages";
import { type LanguageOption, LanguageSelector } from "../ui/LanguageSelector";

export const LocaleSelector = ({ locale }: { locale: Locale }) => {
  const onSelect = (language: LanguageOption) => {
    const url = new URL(window.location.href);
    url.searchParams.set("lang", language.code);
    window.location.assign(url.toString());
  };

  return <LanguageSelector defaultLanguage={locale} onSelect={onSelect} />;
};
