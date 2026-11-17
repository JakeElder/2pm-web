import type { Client as PgClient } from "pg";

import { Logger } from "../log";

type Subscriber = (payload: string) => void;
type PayloadKey = (payload: string) => string | undefined;

/** Creates the dedicated connection used by a channel's shared listener. */
export type NewClient = () => PgClient;

const DEFAULT_RECONNECT_DELAY_MS = 1_000;
const channelIdentifier = (channel: string): string =>
  /^[a-z_][a-z0-9_]*$/.test(channel)
    ? channel
    : `"${channel.replaceAll('"', '""')}"`;

/** One dedicated connection per channel fans out to in-process subscribers.
 * It opens with the first subscriber, closes with the last, and reconnects
 * while subscribers remain. */
export const createListen = (
  newClient: NewClient,
  reconnectDelayMs = DEFAULT_RECONNECT_DELAY_MS,
  payloadKey?: PayloadKey,
) => {
  const channels = new Map<string, ReturnType<typeof createChannelListener>>();

  const createChannelListener = (channel: string) => {
    const subscribers = new Set<Subscriber>();
    const keyedSubscribers = new Map<string, Set<Subscriber>>();
    const reported = new WeakSet<PgClient>();
    let subscriberCount = 0;
    let client: PgClient | undefined;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let opening: Promise<void> | undefined;

    const handler = (msg: { channel: string; payload?: string }) => {
      if (msg.channel !== channel || msg.payload === undefined) {
        return;
      }
      // One throwing subscriber cannot break fanout to the others.
      const deliver = (subscriber: Subscriber) => {
        try {
          subscriber(msg.payload!);
        } catch {}
      };
      subscribers.forEach(deliver);
      // Decode keyed payloads once; unkeyed subscribers retain full fanout.
      if (keyedSubscribers.size > 0 && payloadKey) {
        const key = payloadKey(msg.payload);
        if (key !== undefined) {
          keyedSubscribers.get(key)?.forEach(deliver);
        }
      }
    };
    const report = (err: unknown) => {
      Logger.event("database.listener.failed", { err: String(err) });
    };
    const schedule = () => {
      if (reconnectTimer || subscriberCount === 0) {
        return;
      }
      reconnectTimer = setTimeout(() => {
        reconnectTimer = undefined;
        void open().then(
          () => {
            if (subscriberCount > 0) {
              Logger.event("database.listener.reconnected", {});
            }
          },
          () => schedule(),
        );
      }, reconnectDelayMs);
    };
    const fail = (target: PgClient, err: unknown) => {
      if (!reported.has(target)) {
        reported.add(target);
        report(err);
      }
      if (client === target) {
        client = undefined;
        schedule();
      }
      void target.end().catch(() => {});
    };
    const tryOpen = async (): Promise<void> => {
      const next = newClient();
      client = next;
      next.on("notification", handler);
      next.on("error", (err) => fail(next, err));
      try {
        await next.connect();
        await next.query(`LISTEN ${channelIdentifier(channel)}`);
        // The last subscriber can leave while this connection is opening.
        if (subscriberCount === 0) {
          await next.end();
        }
      } catch (err) {
        fail(next, err);
        throw err;
      }
    };
    /** Resolves only once LISTEN is active so a late joiner can hydrate without
     * a lost-notify window; concurrent callers share one open. */
    const open = (): Promise<void> => {
      if (!opening && !client && !reconnectTimer) {
        opening = tryOpen().finally(() => {
          opening = undefined;
        });
      }
      return opening ?? Promise.resolve();
    };
    const release = async (): Promise<void> => {
      if (subscriberCount > 0) {
        return;
      }
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }
      reconnectTimer = undefined;
      const current = client;
      client = undefined;
      if (!current) {
        return;
      }
      current.off("notification", handler);
      try {
        await current.query(`UNLISTEN ${channelIdentifier(channel)}`);
      } catch (err) {
        report(err);
      }
      try {
        await current.end();
      } catch (err) {
        report(err);
      }
    };

    return {
      subscribers,
      keyedSubscribers,
      open,
      release,
      count: () => subscriberCount,
      add: (cb: Subscriber, key?: string) => {
        let bucket = subscribers;
        if (key !== undefined && payloadKey) {
          let keyed = keyedSubscribers.get(key);
          if (!keyed) {
            keyed = new Set<Subscriber>();
            keyedSubscribers.set(key, keyed);
          }
          bucket = keyed;
        }
        const previousSize = bucket.size;
        bucket.add(cb);
        if (bucket.size > previousSize) {
          subscriberCount++;
        }
        return {
          bucket,
          key: key !== undefined && payloadKey ? key : undefined,
        };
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
  };

  /** LISTENs over the shared connection. Cleanup is non-throwing so
   * fire-and-forget SSE teardown is safe. */
  const listen = async (
    channel: string,
    cb: (payload: string) => void,
    key?: string,
  ): Promise<{ unlisten: () => Promise<void> }> => {
    let listener = channels.get(channel);
    if (!listener) {
      listener = createChannelListener(channel);
      channels.set(channel, listener);
    }
    const subscription = listener.add(cb, key);
    try {
      await listener.open();
    } catch {
      // The failure path already logged and scheduled the first reconnect.
    }
    let done = false;
    return {
      unlisten: async () => {
        if (done) {
          return;
        }
        done = true;
        listener.remove(subscription, cb);
        if (listener.count() > 0) {
          return;
        }
        if (channels.get(channel) === listener) {
          channels.delete(channel);
        }
        await listener.release();
      },
    };
  };

  return listen;
};
