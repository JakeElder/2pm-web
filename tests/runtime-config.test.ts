import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createMemoryAdapter } from "@infra/runtime-config";
import { createRuntimeConfigAdapter } from "../src/lib/runtime-config-adapter";
import {
  createAppRuntimeConfig,
  type AppRuntimeConfigClient,
} from "../src/lib/runtime-config-client";
import { isMaintenanceMode, setMaintenanceMode } from "../src/lib/maintenance";

const clients: AppRuntimeConfigClient[] = [];
const directories: string[] = [];

beforeEach(() => {
  setMaintenanceMode(false);
});

afterEach(async () => {
  for (const client of clients.splice(0)) await client.close();
  await Promise.all(
    directories
      .splice(0)
      .map((path) => rm(path, { recursive: true, force: true })),
  );
});

const eventually = async (assertion: () => void): Promise<void> => {
  const deadline = Date.now() + 2_000;
  while (Date.now() < deadline) {
    try {
      assertion();
      return;
    } catch {
      await Bun.sleep(10);
    }
  }
  assertion();
};

describe("runtime config composition", () => {
  test("updates maintenance state from validated changes", async () => {
    const adapter = createMemoryAdapter();
    const client = createAppRuntimeConfig(adapter);
    clients.push(client);
    await client.start();
    expect(isMaintenanceMode()).toBe(false);

    adapter.set("maintenance-mode", "true");
    await eventually(() => expect(isMaintenanceMode()).toBe(true));
    expect(client.get("maintenance-mode")).toBe(true);
  });

  test("hydrates the selected file backend", async () => {
    const directory = await mkdtemp(join(tmpdir(), "2pm-runtime-config-"));
    directories.push(directory);
    const path = join(directory, "config.json");
    await writeFile(path, JSON.stringify({ "maintenance-mode": true }));
    const client = createAppRuntimeConfig(
      createRuntimeConfigAdapter({
        RUNTIME_CONFIG_BACKEND: "file",
        RUNTIME_CONFIG_FILE: path,
        RUNTIME_CONFIG_REDIS_DSN: "",
      }),
    );
    clients.push(client);
    await client.start();

    expect(client.get("maintenance-mode")).toBe(true);
    expect(isMaintenanceMode()).toBe(true);
  });

  test("requires a Redis DSN only for the Redis backend", () => {
    expect(() =>
      createRuntimeConfigAdapter({
        RUNTIME_CONFIG_BACKEND: "redis",
        RUNTIME_CONFIG_FILE: "unused",
        RUNTIME_CONFIG_REDIS_DSN: "",
      }),
    ).toThrow("RUNTIME_CONFIG_REDIS_DSN is required");
  });

  test("rejects unknown backends", () => {
    expect(() =>
      createRuntimeConfigAdapter({
        RUNTIME_CONFIG_BACKEND: "other",
        RUNTIME_CONFIG_FILE: "unused",
        RUNTIME_CONFIG_REDIS_DSN: "",
      }),
    ).toThrow("RUNTIME_CONFIG_BACKEND must be file or redis");
  });
});
