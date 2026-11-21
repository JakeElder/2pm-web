import { createHmac } from "node:crypto";

import { Valkey } from "iovalkey";

import { config } from "./config";
import { Logger } from "./log";

type Subscriber = (payload: string) => void;
type Subscription = { unlisten: () => Promise<void> };

/** Valkey channel carrying { sessionKey, emailId, state } after applied transitions. */
export const EMAIL_STATUS_CHANNEL = "2pm-web:email-status";

/** Delivery events fan out on per-session channels so each pod receives only
 * the events for streams it holds; fleet-wide rate no longer scales per-pod
 * subscriber work. */
export const keyedStatusChannel = (sessionKey: string): string =>
  `${EMAIL_STATUS_CHANNEL}:k:${sessionKey}`;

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

type ChannelState = {
  subscribers: Set<Subscriber>;
  keyedSubscribers: Map<string, Set<Subscriber>>;
};

const channels = new Map<string, ChannelState>();
let subscriberClient: Valkey | undefined;
let clientChannels = new Set<string>();
let opening: Promise<void> | undefined;
let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
let publisher: Valkey | undefined;

const report = (err: unknown): void => {
  Logger.event("email.events.bus.failed", { err: String(err) });
};

const onClientError = (err: Error): void => {
  Logger.event("valkey.client.failed", { err: String(err) });
};

const activeChannels = (): string[] => {
  const active: string[] = [];
  for (const [channel, state] of channels) {
    if (state.subscribers.size > 0 || state.keyedSubscribers.size > 0) {
      active.push(channel);
    }
  }
  return active;
};

const deliver = (channel: string, payload: string): void => {
  const state = channels.get(channel);
  if (!state) {
    return;
  }
  const receive = (subscriber: Subscriber) => {
    try {
      subscriber(payload);
    } catch {}
  };
  state.subscribers.forEach(receive);
  const key = payloadKey(payload);
  if (key !== undefined) {
    state.keyedSubscribers.get(key)?.forEach(receive);
  }
};

const handler = (receivedChannel: string, payload: string): void => {
  deliver(receivedChannel, payload);
};

const closeSubscriberClient = (): void => {
  const current = subscriberClient;
  subscriberClient = undefined;
  clientChannels = new Set();
  if (!current) {
    return;
  }
  current.off("message", handler);
  current.disconnect();
};

const scheduleReconnect = (): void => {
  if (reconnectTimer || activeChannels().length === 0) {
    return;
  }
  reconnectTimer = setTimeout(() => {
    reconnectTimer = undefined;
    void openSubscriberClient();
  }, 1_000);
};

const cancelReconnect = (): void => {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = undefined;
  }
};

const openSubscriberClient = async (): Promise<void> => {
  if (subscriberClient) {
    return;
  }
  if (activeChannels().length === 0) {
    return;
  }
  if (opening) {
    await opening;
    return;
  }
  const connect = async (): Promise<void> => {
    const next = new Valkey(config.APP_VALKEY_DSN, CLIENT_OPTIONS);
    subscriberClient = next;
    next.on("message", handler);
    next.on("error", (err: Error) => {
      onClientError(err);
      if (subscriberClient === next) {
        closeSubscriberClient();
        scheduleReconnect();
      }
    });
    try {
      await next.connect();
      if (subscriberClient !== next) {
        return;
      }
      // Membership is recomputed from current desired state after every
      // await: an unlisten that raced this batch may have already queued an
      // UNSUBSCRIBE, and stale membership would suppress a later resubscribe.
      for (;;) {
        const active = activeChannels();
        if (active.length === 0) {
          closeSubscriberClient();
          return;
        }
        const missing = active.filter(
          (channel) => !clientChannels.has(channel),
        );
        if (missing.length === 0) {
          return;
        }
        await next.subscribe(...missing);
        if (subscriberClient !== next) {
          return;
        }
        for (const channel of missing) {
          if (activeChannels().includes(channel)) {
            clientChannels.add(channel);
          }
        }
      }
    } catch (err) {
      if (subscriberClient === next) {
        closeSubscriberClient();
        report(err);
        scheduleReconnect();
      }
    }
  };
  opening = connect().finally(() => {
    opening = undefined;
  });
  await opening;
};

const subscribeChannel = async (channel: string): Promise<void> => {
  const client = subscriberClient;
  if (client && !clientChannels.has(channel)) {
    clientChannels.add(channel);
    try {
      await client.subscribe(channel);
    } catch (err) {
      clientChannels.delete(channel);
      report(err);
      if (subscriberClient === client) {
        // Reconcile through a fresh connection rather than diverging from
        // server state.
        closeSubscriberClient();
        scheduleReconnect();
      }
    }
  }
};

const unsubscribeChannel = async (channel: string): Promise<void> => {
  clientChannels.delete(channel);
  const client = subscriberClient;
  if (client) {
    try {
      await client.unsubscribe(channel);
    } catch (err) {
      report(err);
      if (subscriberClient === client) {
        closeSubscriberClient();
        scheduleReconnect();
      }
    }
  }
};

const stateFor = (channel: string): ChannelState => {
  let state = channels.get(channel);
  if (!state) {
    state = { subscribers: new Set(), keyedSubscribers: new Map() };
    channels.set(channel, state);
  }
  return state;
};

/** Subscribes before snapshot hydration; callers resubscribe after reconnects.
 * Keyed subscribers route by session HMAC without cross-session fanout. */
export const listenEmailEvent = async (
  channel: string,
  cb: Subscriber,
  key?: string,
): Promise<Subscription> => {
  const state = stateFor(channel);
  const wasActive =
    state.subscribers.size > 0 || state.keyedSubscribers.size > 0;
  let bucket: Set<Subscriber>;
  if (key !== undefined) {
    let keyed = state.keyedSubscribers.get(key);
    if (!keyed) {
      keyed = new Set<Subscriber>();
      state.keyedSubscribers.set(key, keyed);
    }
    bucket = keyed;
  } else {
    bucket = state.subscribers;
  }
  bucket.add(cb);
  if (!wasActive) {
    await openSubscriberClient();
    await subscribeChannel(channel);
  }
  let done = false;
  return {
    unlisten: async () => {
      if (done) {
        return;
      }
      done = true;
      bucket.delete(cb);
      if (key !== undefined && bucket.size === 0) {
        state.keyedSubscribers.delete(key);
      }
      if (
        state.subscribers.size === 0 &&
        state.keyedSubscribers.size === 0 &&
        channels.get(channel) === state
      ) {
        channels.delete(channel);
        await unsubscribeChannel(channel);
        if (activeChannels().length === 0) {
          cancelReconnect();
          closeSubscriberClient();
        }
      }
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
  cancelReconnect();
  closeSubscriberClient();
  publisher = undefined;
};
