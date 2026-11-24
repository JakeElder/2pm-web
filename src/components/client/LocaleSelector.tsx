"use client";

import type { LocaleOption } from "../../lib/i18n/locale-options";
import type { Locale } from "../../lib/i18n/messages";
import { LanguageSelector } from "../ui/LanguageSelector";

export const LocaleSelector = ({
  locale,
  options,
  country,
}: {
  locale: Locale;
  options: LocaleOption[];
  country?: string;
}) => {
  return (
    <LanguageSelector locale={locale} options={options} country={country} />
  );
};
