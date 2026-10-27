import {
  createFileAdapter,
  createRedisAdapter,
  type RuntimeConfigAdapter,
} from "@infra/runtime-config";

export type RuntimeConfigAdapterSettings = {
  RUNTIME_CONFIG_BACKEND: string;
  RUNTIME_CONFIG_FILE: string;
  RUNTIME_CONFIG_REDIS_DSN: string;
};

export const createRuntimeConfigAdapter = (
  settings: RuntimeConfigAdapterSettings,
): RuntimeConfigAdapter => {
  if (settings.RUNTIME_CONFIG_BACKEND === "file") {
    return createFileAdapter({ path: settings.RUNTIME_CONFIG_FILE });
  }
  if (settings.RUNTIME_CONFIG_BACKEND === "redis") {
    if (settings.RUNTIME_CONFIG_REDIS_DSN.length === 0) {
      throw new Error(
        "RUNTIME_CONFIG_REDIS_DSN is required when RUNTIME_CONFIG_BACKEND=redis",
      );
    }
    return createRedisAdapter({
      url: settings.RUNTIME_CONFIG_REDIS_DSN,
      namespace: "2pm-web",
    });
  }
  throw new Error("RUNTIME_CONFIG_BACKEND must be file or redis");
};
