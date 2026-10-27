import { Type } from "@sinclair/typebox";
import {
  createRuntimeConfig,
  type RuntimeConfigAdapter,
  type RuntimeConfigClient,
  type RuntimeConfigLogger,
} from "@infra/runtime-config";
import { setMaintenanceMode } from "./maintenance";

const keys = {
  "maintenance-mode": {
    schema: Type.Boolean(),
    defaultValue: false,
  },
};

export type AppRuntimeConfigClient = RuntimeConfigClient<typeof keys>;

export const createAppRuntimeConfig = (
  adapter: RuntimeConfigAdapter,
  log?: RuntimeConfigLogger,
): AppRuntimeConfigClient => {
  const client = createRuntimeConfig({ adapter, keys, log });
  client.watch("maintenance-mode", ({ value }) => {
    setMaintenanceMode(value);
  });
  return client;
};
