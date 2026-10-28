import { describe, expect, test } from "bun:test";
import {
  createMemoryAdapter,
  createRuntimeConfig,
} from "@infra/runtime-config";
import { runtimeConfigKeys } from "../src/lib/runtime-config-keys";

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

describe("runtime config keys", () => {
  test("hydrates and updates maintenance mode with boolean types", async () => {
    const adapter = createMemoryAdapter();
    const client = createRuntimeConfig({ adapter, keys: runtimeConfigKeys });
    await client.start();
    expect(client.get("maintenance-mode")).toBe(false);

    adapter.set("maintenance-mode", "true");
    await eventually(() => expect(client.get("maintenance-mode")).toBe(true));
    await client.close();
  });
});
