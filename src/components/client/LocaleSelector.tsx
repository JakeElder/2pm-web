"use client";

import { type Locale, locales } from "../../lib/i18n/messages";
import {
  defaultLanguages,
  type LanguageOption,
  LanguageSelector,
} from "../ui/LanguageSelector";

const languages = defaultLanguages.filter((language) =>
  locales.includes(language.code as Locale),
);

export const LocaleSelector = ({ locale }: { locale: Locale }) => {
  const onSelect = (language: LanguageOption) => {
    const url = new URL(window.location.href);
    url.searchParams.set("lang", language.code);
    window.location.assign(url.toString());
  };

  return (
    <LanguageSelector
      languages={languages}
      defaultLanguage={locale}
      onSelect={onSelect}
    />
  );
};
