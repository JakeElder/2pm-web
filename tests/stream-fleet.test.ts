import { beforeEach, describe, expect, mock, test } from "bun:test";

const state: {
  fleet: string | null;
  counts: Record<string, string | null>;
} = {
  fleet: null,
  counts: {},
};

const wire = () => ({
  on: () => wire(),
  get: async (key: string) =>
    key.endsWith(":fleet") ? state.fleet : (state.counts[key] ?? null),
  mget: async (...keys: string[]) => keys.map((key) => state.counts[key] ?? null),
  connect: async () => undefined,
  subscribe: async () => undefined,
  quit: async () => undefined,
  duplicate: () => wire(),
});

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
  selectStreamHost,
  hydrateStreamFleet,
} = await import("../src/lib/stream-fleet");

const fleetJson = (nodes: object) =>
  JSON.stringify({ per_node: 7000, nodes: JSON.stringify(nodes) });

beforeEach(() => {
  state.fleet = null;
  state.counts = {};
});

describe("stream fleet", () => {
  test("hydration filters heartbeated-out nodes and orders least-loaded", async () => {
    state.fleet = fleetJson({
      "relay-a": "https://s0.stream.stage.2pm.io",
      "relay-b": "https://s1.stream.stage.2pm.io",
    });
    state.counts["infra-kv:stream-relay:connections:relay-a"] = "4100";
    // relay-b absent: its heartbeat expired; never selected
    await hydrateStreamFleet();
    expect(healthyStreamNodes()).toEqual([
      {
        id: "relay-a",
        host: "https://s0.stream.stage.2pm.io",
        connections: 4100,
      },
    ]);
    expect(selectStreamHost()).toBe("https://s0.stream.stage.2pm.io");
  });

  test("no fleet spec or all-down means no selection", async () => {
    state.fleet = fleetJson({ "relay-a": "https://s0.example" });
    state.counts["infra-kv:stream-relay:connections:relay-a"] = null;
    await hydrateStreamFleet();
    expect(selectStreamHost()).toBeUndefined();
  });

  test("accepts nodes as a native object too", async () => {
    state.fleet = JSON.stringify({
      per_node: 7000,
      nodes: { "relay-a": "https://s0.example" },
    });
    state.counts["infra-kv:stream-relay:connections:relay-a"] = "0";
    await hydrateStreamFleet();
    expect(selectStreamHost()).toBe("https://s0.example");
  });

  test("bare hostnames from the fleet seed become https origins", async () => {
    state.fleet = fleetJson({ "relay-a": "s0.stream.stage.2pm.io" });
    state.counts["infra-kv:stream-relay:connections:relay-a"] = "0";
    await hydrateStreamFleet();
    expect(healthyStreamNodes()[0]?.host).toBe("s0.stream.stage.2pm.io");
    expect(selectStreamHost()).toBe("https://s0.stream.stage.2pm.io");
  });
});
