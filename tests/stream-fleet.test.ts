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
  mget: async (...keys: string[]) =>
    keys.map((key) => state.counts[key] ?? null),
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

const fleetJson = (nodes: object) => JSON.stringify({ nodes: JSON.stringify(nodes) });

const heartbeat = (connections: number, limit: number) =>
  JSON.stringify({ connections, limit });

beforeEach(() => {
  state.fleet = null;
  state.counts = {};
});

describe("stream fleet", () => {
  test("hydration filters heartbeated-out nodes and orders by load ratio", async () => {
    state.fleet = fleetJson({
      "relay-a": "s0.stream.stage.2pm.io",
      "relay-b": "s1.stream.stage.2pm.io",
      "relay-c": "s2.stream.stage.2pm.io",
    });
    // relay-a: big box 4100/7000; relay-b: small box 30/50 (higher ratio);
    // relay-c absent: heartbeat expired, never selected.
    state.counts["infra-kv:stream-relay:connections:relay-a"] =
      heartbeat(4100, 7000);
    state.counts["infra-kv:stream-relay:connections:relay-b"] =
      heartbeat(30, 50);
    await hydrateStreamFleet();
    expect(healthyStreamNodes().map((node) => node.id)).toEqual([
      "relay-a",
      "relay-b",
    ]);
    expect(selectStreamHost()).toBe("https://s0.stream.stage.2pm.io");
  });

  test("full nodes are excluded; all full means no selection", async () => {
    state.fleet = fleetJson({
      "relay-a": "s0.stream.stage.2pm.io",
      "relay-b": "s1.stream.stage.2pm.io",
    });
    state.counts["infra-kv:stream-relay:connections:relay-a"] =
      heartbeat(7000, 7000);
    state.counts["infra-kv:stream-relay:connections:relay-b"] =
      heartbeat(50, 50);
    await hydrateStreamFleet();
    expect(selectStreamHost()).toBeUndefined();

    state.counts["infra-kv:stream-relay:connections:relay-b"] =
      heartbeat(49, 50);
    await hydrateStreamFleet();
    expect(selectStreamHost()).toBe("https://s1.stream.stage.2pm.io");
  });

  test("legacy integer heartbeats stay selectable via raw-count ordering", async () => {
    state.fleet = fleetJson({ "relay-a": "s0.stream.stage.2pm.io" });
    state.counts["infra-kv:stream-relay:connections:relay-a"] = "3";
    await hydrateStreamFleet();
    expect(selectStreamHost()).toBe("https://s0.stream.stage.2pm.io");
  });

  test("no fleet spec or all-down means no selection", async () => {
    state.fleet = fleetJson({ "relay-a": "https://s0.example" });
    state.counts["infra-kv:stream-relay:connections:relay-a"] = null;
    await hydrateStreamFleet();
    expect(selectStreamHost()).toBeUndefined();
  });

  test("bare hostnames from the fleet seed become https origins", async () => {
    state.fleet = fleetJson({ "relay-a": "s0.stream.stage.2pm.io" });
    state.counts["infra-kv:stream-relay:connections:relay-a"] =
      heartbeat(0, 7000);
    await hydrateStreamFleet();
    expect(healthyStreamNodes()[0]?.host).toBe("s0.stream.stage.2pm.io");
    expect(selectStreamHost()).toBe("https://s0.stream.stage.2pm.io");
  });
});
