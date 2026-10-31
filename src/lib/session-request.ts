import { AsyncLocalStorage } from "node:async_hooks";

const storage = new AsyncLocalStorage<string>();

export const getRequestSessionId = (): string | undefined => storage.getStore();

export const runWithSessionId = <T>(
  sessionId: string,
  next: () => Promise<T>,
) => storage.run(sessionId, next);
