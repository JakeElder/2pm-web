import { Valkey } from "iovalkey";

import { config } from "./config";
import { Logger } from "./log";

const globalForValkey = globalThis as typeof globalThis & {
  __2pmWebAppValkey?: Valkey;
};

export const appValkey = (): Valkey =>
  (globalForValkey.__2pmWebAppValkey ??= new Valkey(config.APP_VALKEY_DSN, {
    lazyConnect: true,
    connectTimeout: 1_000,
    commandTimeout: 2_000,
    maxRetriesPerRequest: 2,
  }).on("error", (err: Error) => {
    Logger.event("valkey.client.failed", { err: String(err) });
  }));
