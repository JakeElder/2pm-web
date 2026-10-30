import en from "./messages/en.json";
import th from "./messages/th.json";

export const locales = ["en", "th"] as const;
export type Locale = (typeof locales)[number];
export type Messages = typeof en;

export const defaultLocale: Locale = "en";
export const messages = { en, th } satisfies Record<Locale, Messages>;
