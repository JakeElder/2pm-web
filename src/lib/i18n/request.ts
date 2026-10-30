import { AsyncLocalStorage } from "node:async_hooks";

import { defaultLocale, type Locale } from "./messages";

const storage = new AsyncLocalStorage<Locale>();

export const getLocale = (): Locale => storage.getStore() ?? defaultLocale;

export const runWithLocale = <T>(locale: Locale, next: () => Promise<T>) =>
  storage.run(locale, next);
