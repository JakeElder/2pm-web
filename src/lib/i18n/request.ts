import { AsyncLocalStorage } from "node:async_hooks";

import { defaultLocale, type Locale } from "./messages";

const storage = new AsyncLocalStorage<Locale>();
const countryStorage = new AsyncLocalStorage<string | undefined>();

export const getLocale = (): Locale => storage.getStore() ?? defaultLocale;

export const runWithLocale = <T>(locale: Locale, next: () => Promise<T>) =>
  storage.run(locale, next);

export const getCountry = (): string | undefined => countryStorage.getStore();

export const runWithCountry = <T>(
  country: string | undefined,
  next: () => Promise<T>,
) => countryStorage.run(country, next);
