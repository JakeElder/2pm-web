import {
  createRuntimeConfigFromEnv,
  type RuntimeConfigClient,
} from "@infra/kv/runtime-config";

import { config } from "./config";
import { Logger } from "./log";
import { runtimeConfigKeys } from "./runtime-config-keys";

// Vite reloads app modules but not preloads; retain the started client.
const globalForRuntimeConfig = globalThis as typeof globalThis & {
  __2pmWebRuntimeConfig?: RuntimeConfigClient<typeof runtimeConfigKeys>;
};

export const runtimeConfig = (globalForRuntimeConfig.__2pmWebRuntimeConfig ??=
  createRuntimeConfigFromEnv({
    env: config,
    keys: runtimeConfigKeys,
    log: Logger,
  }));
