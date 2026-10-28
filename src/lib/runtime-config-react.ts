"use client";

import { createReactRuntimeConfig } from "@infra/runtime-config/react";
import { runtimeConfigKeys } from "./runtime-config-keys";

const reactRuntimeConfig = createReactRuntimeConfig(runtimeConfigKeys);

export const RuntimeConfigProvider = reactRuntimeConfig.RuntimeConfigProvider;
export const useRuntimeConfig = reactRuntimeConfig.useRuntimeConfig;
