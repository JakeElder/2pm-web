import type { Client as PgClient } from "pg";

import { Logger } from "../log";

type Subscriber = (payload: string) => void;

/** Creates the dedicated connection a channel's shared listener runs on. */
export type NewClient = () => PgClient;

const DEFAULT_RECONNECT_DELAY_MS = 1_000;

/**
 * One dedicated connection per channel fans out to in-process subscribers.
 * It opens with the first subscriber, closes with the last, and reconnects
 * while subscribers remain.
 */
export const createListen = (
  newClient: NewClient,
  reconnectDelayMs = DEFAULT_RECONNECT_DELAY_MS,
) => {
  const channels = new Map<string, ReturnType<typeof createChannelListener>>();

  const createChannelListener = (channel: string) => {
    const subscribers = new Set<Subscriber>();
    const reported = new WeakSet<PgClient>();
    let client: PgClient | undefined;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let opening: Promise<void> | undefined;

    // Fanout isolation: one throwing subscriber cannot break the others.
    const handler = (msg: { channel: string; payload?: string }) => {
      if (msg.channel !== channel || msg.payload === undefined) {
        return;
      }
      for (const subscriber of subscribers) {
        try {
          subscriber(msg.payload);
        } catch {}
      }
    };
    const report = (err: unknown) => {
      Logger.event("database.listener.failed", { err: String(err) });
    };
    const schedule = () => {
      if (reconnectTimer || subscribers.size === 0) {
        return;
      }
      reconnectTimer = setTimeout(() => {
        reconnectTimer = undefined;
        void open().then(
          () => {
            if (subscribers.size > 0) {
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
        await next.query(`LISTEN ${channel}`);
        if (subscribers.size === 0) {
          // the last subscriber left while this connection was opening
          await next.end();
        }
      } catch (err) {
        fail(next, err);
        throw err;
      }
    };
    // Resolves only once LISTEN is active, so a late joiner hydrates its
    // snapshot without a lost-notify window; concurrent callers share one open.
    const open = (): Promise<void> => {
      if (!opening && !client && !reconnectTimer) {
        opening = tryOpen().finally(() => {
          opening = undefined;
        });
      }
      return opening ?? Promise.resolve();
    };
    const release = async (): Promise<void> => {
      if (subscribers.size > 0) {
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
        await current.query(`UNLISTEN ${channel}`);
      } catch (err) {
        report(err);
      }
      try {
        await current.end();
      } catch (err) {
        report(err);
      }
    };

    return { subscribers, open, release };
  };

  /**
   * LISTEN on a channel over its shared connection. Cleanup is
   * non-throwing so fire-and-forget SSE teardown is safe.
   */
  const listen = async (
    channel: string,
    cb: (payload: string) => void,
  ): Promise<{ unlisten: () => Promise<void> }> => {
    let listener = channels.get(channel);
    if (!listener) {
      listener = createChannelListener(channel);
      channels.set(channel, listener);
    }
    listener.subscribers.add(cb);
    try {
      await listener.open();
    } catch {
      // the failure path already logged and scheduled the first reconnect
    }
    let done = false;
    return {
      unlisten: async () => {
        if (done) {
          return;
        }
        done = true;
        listener.subscribers.delete(cb);
        if (listener.subscribers.size > 0) {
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
