import {
  createMemoryAdapter,
  createRuntimeConfig,
} from "@infra/kv/runtime-config";
import { describe, expect, test } from "bun:test";

import { watchRuntimeConfigChanges } from "../src/lib/runtime-config-changes";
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
    expect(client.get()).toMatchObject({
      "su-gate-enabled": false,
      "maintenance-mode": false,
      "rate-limit.email-addresses.request-code": {
        mode: "live",
        points: 10,
        durationSeconds: 600,
        blockDurationSeconds: 0,
      },
      "rate-limit.api.rx-claims": {
        mode: "live",
        points: 10,
        durationSeconds: 60,
        blockDurationSeconds: 0,
      },
      "rate-limit.hearts.click": {
        mode: "live",
        points: 10,
        durationSeconds: 60,
        blockDurationSeconds: 0,
      },
    });

    adapter.set("maintenance-mode", "true");
    await eventually(() =>
      expect(client.get()).toMatchObject({ "maintenance-mode": true }),
    );
    await client.close();
  });

  test("diffs the complete previous and current snapshots", async () => {
    const adapter = createMemoryAdapter();
    const client = createRuntimeConfig({ adapter, keys: runtimeConfigKeys });
    await client.start();
    const changes: {
      previousValue: unknown;
      value: unknown;
      diff: string;
    }[] = [];
    watchRuntimeConfigChanges(client, (change) => changes.push(change));

    adapter.set("maintenance-mode", "true");
    await eventually(() => expect(changes).toHaveLength(1));
    expect(changes[0]).toMatchObject({
      previousValue: expect.objectContaining({ "maintenance-mode": false }),
      value: expect.objectContaining({ "maintenance-mode": true }),
    });
    expect(changes[0]!.diff).toContain('-  "maintenance-mode": false');
    expect(changes[0]!.diff).toContain('+  "maintenance-mode": true');
    expect(changes[0]!.diff).not.toContain("@@");
    await client.close();
  });
});
