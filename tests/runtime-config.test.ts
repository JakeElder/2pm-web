import {
  createMemoryAdapter,
  createRuntimeConfig,
} from "@infra/runtime-config";
import { describe, expect, test } from "bun:test";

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
  test("hydrates and updates the complete typed key set", async () => {
    const adapter = createMemoryAdapter();
    const client = createRuntimeConfig({ adapter, keys: runtimeConfigKeys });
    await client.start();
    expect(client.get()).toEqual({
      "maintenance-mode": false,
      "mail-lane": "mailpace",
    });

    adapter.set("maintenance-mode", "true");
    adapter.set("mail-lane", '"king"');
    await eventually(() =>
      expect(client.get()).toEqual({
        "maintenance-mode": true,
        "mail-lane": "king",
      }),
    );

    adapter.set("mail-lane", '"maileroo"');
    await eventually(() => expect(client.get("mail-lane")).toBe("maileroo"));
    await client.close();
  });
});
