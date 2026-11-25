"use client";

import { createInstance } from "i18next";
import { type ReactNode, useState } from "react";
import { I18nextProvider, initReactI18next } from "react-i18next";

import type { Locale, Messages } from "../lib/i18n/messages";

type I18nProviderProps = {
  children: ReactNode;
  locale: Locale;
  resources: Partial<Record<Locale, Partial<Messages>>>;
};

export const I18nProvider = ({
  children,
  locale,
  resources,
}: I18nProviderProps) => {
  const [instance] = useState(() => {
    const instance = createInstance().use(initReactI18next);
    instance.init({
      defaultNS: "translation",
      fallbackLng: "en",
      initAsync: false,
      interpolation: { escapeValue: false },
      lng: locale,
      resources: Object.fromEntries(
        Object.entries(resources).map(([language, messages]) => [
          language,
          { translation: messages },
        ]),
      ),
    });
    return instance;
  });

  return <I18nextProvider i18n={instance}>{children}</I18nextProvider>;
};
