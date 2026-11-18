import { AsyncLocalStorage } from "node:async_hooks";

import type { Span } from "@opentelemetry/api";

import type { Locale } from "./i18n/messages";

/** Presented session id and detected locale carried through request context. */
export type RequestSession = { id?: string; locale: Locale };

const storage = new AsyncLocalStorage<RequestSession>();
const rootSpanStorage = new AsyncLocalStorage<Span>();

export const getRequestSession = (): RequestSession | undefined =>
  storage.getStore();

export const getRequestSessionId = (): string | undefined =>
  storage.getStore()?.id;

export const runWithSession = <T>(
  session: RequestSession,
  next: () => Promise<T>,
) => storage.run(session, next);

export const getRequestRootSpan = (): Span | undefined =>
  rootSpanStorage.getStore();

export const runWithRequestRoot = <T>(
  span: Span,
  next: () => Promise<T>,
): Promise<T> => rootSpanStorage.run(span, next);
