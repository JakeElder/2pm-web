"use client";

import { createReactRuntimeConfig } from "@infra/kv/runtime-config/react";

import { runtimeConfigKeys } from "./runtime-config-keys";

// HMR re-evaluates this module and would mint a second context, leaving a
// mounted provider on the old one; retain the instance like lib/runtime-config.
const globalForReactRuntimeConfig = globalThis as typeof globalThis & {
  __2pmWebReactRuntimeConfig?: ReturnType<
    typeof createReactRuntimeConfig<typeof runtimeConfigKeys>
  >;
};

const reactRuntimeConfig =
  (globalForReactRuntimeConfig.__2pmWebReactRuntimeConfig ??=
    createReactRuntimeConfig(runtimeConfigKeys));

export const RuntimeConfigProvider = reactRuntimeConfig.RuntimeConfigProvider;
export const useRuntimeConfig = reactRuntimeConfig.useRuntimeConfig;
