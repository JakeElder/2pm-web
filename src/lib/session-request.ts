import { AsyncLocalStorage } from "node:async_hooks";

import type { Locale } from "./i18n/messages";

/** The presented session and detected locale, carried through request context. */
export type RequestSession = { id?: string; locale: Locale };

const storage = new AsyncLocalStorage<RequestSession>();

export const getRequestSession = (): RequestSession | undefined =>
  storage.getStore();

export const getRequestSessionId = (): string | undefined =>
  storage.getStore()?.id;

export const runWithSession = <T>(
  session: RequestSession,
  next: () => Promise<T>,
) => storage.run(session, next);
