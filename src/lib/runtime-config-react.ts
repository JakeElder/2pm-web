"use client";

import { createReactRuntimeConfig } from "@infra/runtime-config/react";

import { runtimeConfigKeys } from "./runtime-config-keys";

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
