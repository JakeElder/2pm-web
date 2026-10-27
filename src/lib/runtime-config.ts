import { config } from "./config";
import { Logger } from "./log";
import { createRuntimeConfigAdapter } from "./runtime-config-adapter";
import { createAppRuntimeConfig } from "./runtime-config-client";

const runtime = createAppRuntimeConfig(
  createRuntimeConfigAdapter(config),
  Logger,
);

export const startRuntimeConfig = (): Promise<void> => runtime.start();

export const closeRuntimeConfig = (): Promise<void> => runtime.close();
