import { createHmac } from "node:crypto";

import { Client as PgClient } from "pg";

import { config } from "./config";
import { createListen } from "./db/listen";

type Subscriber = (payload: string) => void;
type Subscription = { unlisten: () => Promise<void> };

export const emailEventKey = (sessionId: string): string =>
  createHmac("sha256", config.EMAIL_EVENTS_BEARER_AUTH_TOKEN)
    .update(sessionId)
    .digest("hex");

const payloadKey = (payload: string): string | undefined => {
  try {
    const parsed = JSON.parse(payload) as { sessionId?: unknown };
    return typeof parsed.sessionId === "string"
      ? emailEventKey(parsed.sessionId)
      : undefined;
  } catch {
    return undefined;
  }
};

const normalizePayload = (payload: string): string => {
  try {
    const parsed = JSON.parse(payload) as {
      sessionId?: unknown;
      emailId?: unknown;
      state?: unknown;
    };
    if (typeof parsed.sessionId !== "string") {
      return payload;
    }
    return JSON.stringify({
      sessionKey: emailEventKey(parsed.sessionId),
      emailId: parsed.emailId,
      state: parsed.state,
    });
  } catch {
    return payload;
  }
};

const pgListen = createListen(
  () => new PgClient({ connectionString: config.PG_DSN }),
  1_000,
  payloadKey,
);

/** Subscribes before snapshot hydration and hides bearer ids from subscribers. */
export const listenEmailEvent = async (
  channel: string,
  cb: Subscriber,
  key?: string,
): Promise<Subscription> =>
  pgListen(channel, (payload) => cb(normalizePayload(payload)), key);
