import {
  createRuntimeConfigFromEnv,
  type RuntimeConfigClient,
} from "@infra/runtime-config";

import { config } from "./config";
import { Logger } from "./log";
import { runtimeConfigKeys } from "./runtime-config-keys";

const globalForRuntimeConfig = globalThis as typeof globalThis & {
  __2pmWebRuntimeConfig?: RuntimeConfigClient<typeof runtimeConfigKeys>;
};

export const runtimeConfig = (globalForRuntimeConfig.__2pmWebRuntimeConfig ??=
  createRuntimeConfigFromEnv({
    env: config,
    keys: runtimeConfigKeys,
    log: Logger,
  }));
