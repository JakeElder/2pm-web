import { createHmac } from "node:crypto";

import { Valkey } from "iovalkey";

import { config } from "./config";
import { Logger } from "./log";

type Subscriber = (payload: string) => void;
type Subscription = { unlisten: () => Promise<void> };

/** Valkey channel carrying { sessionKey, emailId, state } after applied transitions. */
export const EMAIL_STATUS_CHANNEL = "2pm-web:email-status";

/** Keys event routing by an HMAC so raw session ids never enter payloads. */
export const emailEventKey = (sessionId: string): string =>
  createHmac("sha256", config.EMAIL_EVENTS_BEARER_AUTH_TOKEN)
    .update(sessionId)
    .digest("hex");

const payloadKey = (payload: string): string | undefined => {
  try {
    const parsed = JSON.parse(payload) as { sessionKey?: unknown };
    return typeof parsed.sessionKey === "string"
      ? parsed.sessionKey
      : undefined;
  } catch {
    return undefined;
  }
};

const CLIENT_OPTIONS = {
  lazyConnect: true,
  connectTimeout: 1_000,
  maxRetriesPerRequest: 1,
} as const;

const channels = new Map<string, ReturnType<typeof createChannel>>();
let publisher: Valkey | undefined;

const report = (err: unknown): void => {
  Logger.event("email.events.bus.failed", { err: String(err) });
};

const onClientError = (err: Error): void => {
  Logger.event("valkey.client.failed", { err: String(err) });
};

function createChannel(channel: string) {
  const subscribers = new Set<Subscriber>();
  const keyedSubscribers = new Map<string, Set<Subscriber>>();
  let subscriberCount = 0;
  let client: Valkey | undefined;
  let opening: Promise<void> | undefined;
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  let closing = false;

  const deliver = (payload: string) => {
    const receive = (subscriber: Subscriber) => {
      try {
        subscriber(payload);
      } catch {}
    };
    subscribers.forEach(receive);
    const key = payloadKey(payload);
    if (key !== undefined) {
      keyedSubscribers.get(key)?.forEach(receive);
    }
  };
  const handler = (receivedChannel: string, payload: string) => {
    if (receivedChannel === channel) {
      deliver(payload);
    }
  };
  const close = async () => {
    closing = true;
    const current = client;
    client = undefined;
    if (!current) {
      return;
    }
    current.off("message", handler);
    current.disconnect();
  };
  const schedule = () => {
    if (reconnectTimer || subscriberCount === 0) {
      return;
    }
    reconnectTimer = setTimeout(() => {
      reconnectTimer = undefined;
      void open();
    }, 1_000);
  };
  const tryOpen = async () => {
    closing = false;
    const next = new Valkey(config.APP_VALKEY_DSN, CLIENT_OPTIONS);
    client = next;
    next.on("message", handler);
    next.on("error", onClientError);
    try {
      await next.connect();
      await next.subscribe(channel);
      if (subscriberCount === 0) {
        await close();
      }
    } catch (err) {
      const interrupted = closing;
      await close();
      if (!interrupted) {
        report(err);
        schedule();
      }
    }
  };
  const open = async (): Promise<void> => {
    if (opening) {
      await opening;
    }
    if (subscriberCount > 0 && !client && !reconnectTimer) {
      opening = tryOpen().finally(() => {
        opening = undefined;
      });
      await opening;
    }
  };
  const release = async () => {
    if (subscriberCount > 0) {
      return;
    }
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = undefined;
    }
    await close();
  };

  return {
    deliver,
    open,
    release,
    add: (cb: Subscriber, key?: string) => {
      let bucket = subscribers;
      if (key !== undefined) {
        let keyed = keyedSubscribers.get(key);
        if (!keyed) {
          keyed = new Set<Subscriber>();
          keyedSubscribers.set(key, keyed);
        }
        bucket = keyed;
      }
      if (!bucket.has(cb)) {
        subscriberCount++;
      }
      bucket.add(cb);
      return { bucket, key };
    },
    remove: (
      subscription: { bucket: Set<Subscriber>; key?: string },
      cb: Subscriber,
    ) => {
      if (subscription.bucket.delete(cb)) {
        subscriberCount--;
      }
      if (subscription.key !== undefined && subscription.bucket.size === 0) {
        keyedSubscribers.delete(subscription.key);
      }
    },
  };
}

/** Subscribes before snapshot hydration; callers resubscribe after reconnects.
 * Keyed subscribers share one channel connection without cross-session fanout. */
export const listenEmailEvent = async (
  channel: string,
  cb: Subscriber,
  key?: string,
): Promise<Subscription> => {
  let listener = channels.get(channel);
  if (!listener) {
    listener = createChannel(channel);
    channels.set(channel, listener);
  }
  const subscription = listener.add(cb, key);
  await listener.open();
  let done = false;
  return {
    unlisten: async () => {
      if (done) {
        return;
      }
      done = true;
      listener.remove(subscription, cb);
      await listener.release();
    },
  };
};

const getPublisher = (): Valkey => {
  if (!publisher) {
    publisher = new Valkey(config.APP_VALKEY_DSN, {
      ...CLIENT_OPTIONS,
      commandTimeout: 1_000,
    });
    publisher.on("error", onClientError);
  }
  return publisher;
};

/** Notifications are at-most-once; streams hydrate from PostgreSQL and reconcile
 * periodically, so exhausted retries are logged rather than thrown. */
export const publishEmailEvent = async (
  channel: string,
  payload: string,
): Promise<void> => {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await getPublisher().publish(channel, payload);
      return;
    } catch (err) {
      if (attempt === 2) {
        report(err);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 25 * (attempt + 1)));
    }
  }
};

export const resetEmailEventsBus = (): void => {
  channels.clear();
  publisher = undefined;
};
