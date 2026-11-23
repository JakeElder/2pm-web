"use client";

import { type Locale, locales } from "../../lib/i18n/messages";
import { defaultLanguages, LanguageSelector } from "../ui/LanguageSelector";

const languages = defaultLanguages.filter((language) =>
  locales.includes(language.code as Locale),
);

export const LocaleSelector = ({ locale }: { locale: Locale }) => {
  return <LanguageSelector languages={languages} defaultLanguage={locale} />;
};
