import { createKvClient, createValkeyAdapter, type KvClient } from "@infra/kv";
import { Type } from "@sinclair/typebox";

import { config } from "./config";
import { Logger } from "./log";

// One typed registry per infra-kv namespace the 2pm-web ACL user can read;
// keys grow here as the ACL expands. Values are live state: absent is valid
// and no key declares a default.
const kvKeys = {
  connections: { schema: Type.Integer() },
  // Per-node live count from the relay heartbeat (key name is the node id).
  "connections:stream-relay-1": { schema: Type.Integer() },
};

export type KvKey = keyof typeof kvKeys;

const RETRY_DELAYS_MS = [1_000, 5_000, 15_000, 30_000];

const createClient = () =>
  createKvClient({
    adapter: createValkeyAdapter({
      url: config.INFRA_KV_DSN,
      prefix: "infra-kv",
      namespace: "stream-relay",
    }),
    keys: kvKeys,
    log: Logger,
  });

// Vite reloads app modules but not preloads; retain the client holder. The
// facade stays stable across retries, which replace the client underneath
// because the package client is terminally closed after a failed start.
const globalForKv = globalThis as typeof globalThis & {
  __2pmWebKv?: { client: KvClient<typeof kvKeys>; ready: boolean };
};

const state = (globalForKv.__2pmWebKv ??= {
  client: createClient(),
  ready: false,
});

export const kv = {
  get<Key extends KvKey>(key: Key) {
    return state.client.get(key);
  },
  watch<Key extends KvKey>(
    ...args: Parameters<KvClient<typeof kvKeys>["watch"]>
  ) {
    return state.client.watch(...args);
  },
  close() {
    return state.client.close();
  },
};

export const kvEnabled = (): boolean => config.INFRA_KV_DSN !== "";

/** True once the client hydrated; false while retrying or disabled. */
export const kvReady = (): boolean => state.ready;

/**
 * Start the client, retrying with a fresh client and capped backoff. Live
 * state must never gate serving: callers treat !kvReady as feature-off.
 */
export const kvStart = async (): Promise<void> => {
  let attempt = 0;
  for (;;) {
    try {
      await state.client.start();
      state.ready = true;
      return;
    } catch (err) {
      state.ready = false;
      Logger.error(
        { err: String(err), attempt },
        "infra-kv state client failed to start; retrying",
      );
      await Bun.sleep(
        RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)],
      );
      attempt += 1;
      await state.client.close();
      state.client = createClient();
    }
  }
};

/** Last observed value without I/O; undefined before hydration or absence. */
export const kvSnapshot = <Key extends KvKey>(key: Key) => {
  try {
    return kv.get(key);
  } catch {
    return undefined;
  }
};
