import { createKvClient, createValkeyAdapter, type KvClient } from "@infra/kv";
import { Type } from "@sinclair/typebox";

import { config } from "./config";
import { Logger } from "./log";

const kvKeys = {
  connections: { schema: Type.Integer() },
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

export const kvReady = (): boolean => state.ready;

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

export const kvSnapshot = <Key extends KvKey>(key: Key) => {
  try {
    return kv.get(key);
  } catch {
    return undefined;
  }
};
