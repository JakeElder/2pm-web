import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";

const state: {
  fleet: string | null;
  counts: Record<string, string | null>;
} = {
  fleet: null,
  counts: {},
};

const readyHandlers = new Set<() => void | Promise<void>>();
const intervalCallbacks: Array<() => void | Promise<void>> = [];
const originalSetInterval = globalThis.setInterval;
globalThis.setInterval = ((callback: () => void | Promise<void>) => {
  intervalCallbacks.push(callback);
  return { unref: () => undefined };
}) as unknown as typeof setInterval;

const wire = () => {
  const client = {
    on: (event: string, listener: () => void | Promise<void>) => {
      if (event === "ready") {
        readyHandlers.add(listener);
      }
      return client;
    },
    get: async (key: string) =>
      key.endsWith(":fleet") ? state.fleet : (state.counts[key] ?? null),
    mget: async (...keys: string[]) =>
      keys.map((key) => state.counts[key] ?? null),
    connect: async () => undefined,
    subscribe: async () => undefined,
    quit: async () => undefined,
    duplicate: () => wire(),
  };
  return client;
};

mock.module("iovalkey", () => ({
  Valkey: class {
    constructor() {
      return wire() as unknown as this;
    }
  },
}));
mock.module("../src/lib/config", () => ({
  config: { INFRA_KV_DSN: "valkey://test" },
}));
mock.module("../src/lib/log", () => ({
  Logger: { event: () => undefined },
}));

const {
  healthyStreamNodes,
  hydrateStreamFleet,
  liveStreamNodes,
  selectStreamHost,
  streamFleetReady,
} = await import("../src/lib/stream-fleet");

await streamFleetReady();

afterAll(() => {
  globalThis.setInterval = originalSetInterval;
});

const fleetJson = (nodes: object) =>
  JSON.stringify({ nodes: JSON.stringify(nodes) });

const heartbeat = (
  connections: number,
  limit: number,
  audience = connections,
) => JSON.stringify({ connections, audience, limit });

beforeEach(async () => {
  state.fleet = null;
  state.counts = {};
  await hydrateStreamFleet();
});

describe("stream fleet", () => {
  test("hydration filters expired nodes and orders by load ratio", async () => {
    state.fleet = fleetJson({
      "relay-a": "s0.stream.stage.2pm.io",
      "relay-b": "s1.stream.stage.2pm.io",
      "relay-c": "s2.stream.stage.2pm.io",
    });
    state.counts["infra-kv:stream-relay:connections:relay-a"] = heartbeat(
      4100,
      7000,
      4000,
    );
    state.counts["infra-kv:stream-relay:connections:relay-b"] = heartbeat(
      30,
      50,
    );
    await hydrateStreamFleet();
    expect(healthyStreamNodes().map((node) => node.id)).toEqual([
      "relay-a",
      "relay-b",
    ]);
    expect(selectStreamHost()).toBe("https://s0.stream.stage.2pm.io");
  });

  test("full nodes remain live for audience but are not selectable", async () => {
    state.fleet = fleetJson({
      "relay-a": "s0.stream.stage.2pm.io",
      "relay-b": "s1.stream.stage.2pm.io",
    });
    state.counts["infra-kv:stream-relay:connections:relay-a"] = heartbeat(
      7000,
      7000,
      6000,
    );
    state.counts["infra-kv:stream-relay:connections:relay-b"] = heartbeat(
      50,
      50,
    );
    await hydrateStreamFleet();
    expect(liveStreamNodes().map((node) => node.audience)).toEqual([6000, 50]);
    expect(selectStreamHost()).toBeUndefined();

    state.counts["infra-kv:stream-relay:connections:relay-b"] = heartbeat(
      49,
      50,
    );
    await hydrateStreamFleet();
    expect(selectStreamHost()).toBe("https://s1.stream.stage.2pm.io");
  });

  test("legacy and invalid heartbeats fail closed", async () => {
    state.fleet = fleetJson({ "relay-a": "s0.stream.stage.2pm.io" });
    const key = "infra-kv:stream-relay:connections:relay-a";
    const invalid = [
      "3",
      '{"connections":0,"audience":0}',
      '{"connections":0,"audience":0,"limit":0}',
      '{"connections":0,"audience":0,"limit":-1}',
      '{"connections":0,"audience":0,"limit":1.5}',
      '{"connections":-1,"audience":0,"limit":1}',
      '{"connections":1.5,"audience":0,"limit":2}',
      '{"connections":9007199254740992,"audience":0,"limit":9007199254740993}',
      '{"connections":1,"limit":2}',
      '{"connections":1,"audience":2,"limit":2}',
    ];
    for (const raw of invalid) {
      state.counts[key] = raw;
      await hydrateStreamFleet();
      expect(liveStreamNodes()).toEqual([]);
      expect(selectStreamHost()).toBeUndefined();
    }
  });

  test("no fleet spec or all-down means no selection", async () => {
    state.fleet = fleetJson({ "relay-a": "s0.stream.stage.2pm.io" });
    state.counts["infra-kv:stream-relay:connections:relay-a"] = null;
    await hydrateStreamFleet();
    expect(selectStreamHost()).toBeUndefined();
  });

  test("only bare or HTTPS stage relay hostnames become origins", async () => {
    const key = "infra-kv:stream-relay:connections:relay-a";
    for (const host of [
      "s0.stream.stage.2pm.io",
      "https://s0.stream.stage.2pm.io",
    ]) {
      state.fleet = fleetJson({ "relay-a": host });
      state.counts[key] = heartbeat(0, 7000);
      await hydrateStreamFleet();
      expect(selectStreamHost()).toBe("https://s0.stream.stage.2pm.io");
    }
    for (const host of [
      "http://s0.stream.stage.2pm.io",
      "https://s0.stream.stage.2pm.io/path",
      "https://attacker.example",
      "attacker.example",
      "https://s0.stream.stage.2pm.io.attacker.example",
    ]) {
      state.fleet = fleetJson({ "relay-a": host });
      await hydrateStreamFleet();
      expect(selectStreamHost()).toBeUndefined();
    }
  });

  test("periodic reconciliation removes an expired relay", async () => {
    state.fleet = fleetJson({ "relay-a": "s0.stream.stage.2pm.io" });
    const key = "infra-kv:stream-relay:connections:relay-a";
    state.counts[key] = heartbeat(1, 7000);
    await hydrateStreamFleet();
    expect(liveStreamNodes()).toHaveLength(1);

    state.counts[key] = null;
    expect(intervalCallbacks).toHaveLength(1);
    await intervalCallbacks[0]();
    expect(liveStreamNodes()).toEqual([]);
  });

  test("ready events reconcile after a subscription gap", async () => {
    state.fleet = fleetJson({ "relay-a": "s0.stream.stage.2pm.io" });
    const key = "infra-kv:stream-relay:connections:relay-a";
    state.counts[key] = heartbeat(1, 7000);
    await hydrateStreamFleet();
    expect(liveStreamNodes()).toHaveLength(1);

    state.counts[key] = null;
    await Promise.all([...readyHandlers].map((reconcile) => reconcile()));
    expect(liveStreamNodes()).toEqual([]);
  });
});
