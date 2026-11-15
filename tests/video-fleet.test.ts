import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";

const state: {
  fleet: string | null;
  heartbeats: Record<string, string | null>;
} = {
  fleet: null,
  heartbeats: {},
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
      key.endsWith(":fleet") ? state.fleet : (state.heartbeats[key] ?? null),
    mget: async (...keys: string[]) =>
      keys.map((key) => state.heartbeats[key] ?? null),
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
  healthyVideoNodes,
  hydrateVideoFleet,
  liveVideoNodes,
  selectVideoHost,
  videoFleetReady,
} = await import("../src/lib/video-fleet");

await videoFleetReady();

afterAll(() => {
  globalThis.setInterval = originalSetInterval;
});

const fleetJson = (nodes: object, stringify = true) =>
  JSON.stringify({ nodes: stringify ? JSON.stringify(nodes) : nodes });

const heartbeat = ({
  connections = 1,
  outboundBps = 1_000,
  limit = 100,
  limitBps = 100_000,
  url = "http://100.64.0.1:8889",
}: {
  connections?: number;
  outboundBps?: number;
  limit?: number;
  limitBps?: number;
  url?: string;
} = {}) => JSON.stringify({ url, connections, outboundBps, limit, limitBps });

beforeEach(async () => {
  state.fleet = null;
  state.heartbeats = {};
  await hydrateVideoFleet();
});

describe("video fleet", () => {
  test("orders healthy nodes by the greater session or bandwidth load", async () => {
    state.fleet = fleetJson(
      {
        "relay-a": "unused-a",
        "relay-b": "unused-b",
        "relay-c": "unused-c",
      },
      false,
    );
    state.heartbeats["infra-kv:video-relay:connections:relay-a"] = heartbeat({
      connections: 40,
      outboundBps: 10_000,
      url: "http://100.64.0.1:8889",
    });
    state.heartbeats["infra-kv:video-relay:connections:relay-b"] = heartbeat({
      connections: 10,
      outboundBps: 80_000,
      url: "http://100.64.0.2:8889",
    });
    state.heartbeats["infra-kv:video-relay:connections:relay-c"] = heartbeat({
      connections: 20,
      outboundBps: 30_000,
      url: "http://100.64.0.3:8889",
    });
    await hydrateVideoFleet();
    expect(healthyVideoNodes().map((node) => node.id)).toEqual([
      "relay-c",
      "relay-a",
      "relay-b",
    ]);
    expect(selectVideoHost()).toBe("http://100.64.0.3:8889");
  });

  test("session-full and bandwidth-full nodes are not selectable", async () => {
    state.fleet = fleetJson({
      "relay-a": "unused-a",
      "relay-b": "unused-b",
      "relay-c": "unused-c",
    });
    state.heartbeats["infra-kv:video-relay:connections:relay-a"] = heartbeat({
      connections: 100,
      outboundBps: 1_000,
      url: "http://100.64.0.1:8889",
    });
    state.heartbeats["infra-kv:video-relay:connections:relay-b"] = heartbeat({
      connections: 1,
      outboundBps: 100_000,
      url: "http://100.64.0.2:8889",
    });
    state.heartbeats["infra-kv:video-relay:connections:relay-c"] = heartbeat({
      connections: 99,
      outboundBps: 99_999,
      url: "http://100.64.0.3:8889",
    });
    await hydrateVideoFleet();
    expect(liveVideoNodes()).toHaveLength(3);
    expect(healthyVideoNodes().map((node) => node.id)).toEqual(["relay-c"]);
    expect(selectVideoHost()).toBe("http://100.64.0.3:8889");

    state.heartbeats["infra-kv:video-relay:connections:relay-c"] = heartbeat({
      connections: 100,
      outboundBps: 99_999,
    });
    await hydrateVideoFleet();
    expect(selectVideoHost()).toBeUndefined();
  });

  test("invalid heartbeats fail closed", async () => {
    state.fleet = fleetJson({ "relay-a": "unused-a" });
    const key = "infra-kv:video-relay:connections:relay-a";
    const invalid = [
      "3",
      "{}",
      '{"url":"http://100.64.0.1:8889","connections":0,"outboundBps":0,"limit":1}',
      '{"url":"http://100.64.0.1:8889","connections":0,"outboundBps":0,"limitBps":1}',
      '{"url":"http://100.64.0.1:8889","connections":0,"limit":1,"limitBps":1}',
      '{"url":"http://100.64.0.1:8889","outboundBps":0,"limit":1,"limitBps":1}',
      '{"connections":0,"outboundBps":0,"limit":1,"limitBps":1}',
      '{"url":3,"connections":0,"outboundBps":0,"limit":1,"limitBps":1}',
      '{"url":"http://100.64.0.1:8889","connections":-1,"outboundBps":0,"limit":1,"limitBps":1}',
      '{"url":"http://100.64.0.1:8889","connections":0,"outboundBps":-1,"limit":1,"limitBps":1}',
      '{"url":"http://100.64.0.1:8889","connections":1.5,"outboundBps":0,"limit":2,"limitBps":1}',
      '{"url":"http://100.64.0.1:8889","connections":0,"outboundBps":1.5,"limit":1,"limitBps":2}',
      '{"url":"http://100.64.0.1:8889","connections":0,"outboundBps":0,"limit":0,"limitBps":1}',
      '{"url":"http://100.64.0.1:8889","connections":0,"outboundBps":0,"limit":1,"limitBps":0}',
      '{"url":"http://100.64.0.1:8889","connections":0,"outboundBps":0,"limit":-1,"limitBps":1}',
      '{"url":"http://100.64.0.1:8889","connections":0,"outboundBps":0,"limit":1.5,"limitBps":1}',
      '{"url":"http://100.64.0.1:8889","connections":9007199254740992,"outboundBps":0,"limit":9007199254740993,"limitBps":1}',
      '{"url":"http://100.64.0.1:8889","connections":0,"outboundBps":9007199254740992,"limit":1,"limitBps":9007199254740993}',
    ];
    for (const raw of invalid) {
      state.heartbeats[key] = raw;
      await hydrateVideoFleet();
      expect(liveVideoNodes()).toEqual([]);
      expect(selectVideoHost()).toBeUndefined();
    }
  });

  test("only bare HTTP CGNAT IPv4 origins on port 8889 are selectable", async () => {
    const key = "infra-kv:video-relay:connections:relay-a";
    state.fleet = fleetJson({ "relay-a": "unused-a" });
    for (const url of [
      "http://100.64.0.1:8889",
      "http://100.127.255.254:8889/",
    ]) {
      state.heartbeats[key] = heartbeat({ url });
      await hydrateVideoFleet();
      expect(selectVideoHost()).toBe(url.replace(/\/$/, ""));
    }
    for (const url of [
      "https://100.64.0.1:8889",
      "http://100.63.255.255:8889",
      "http://100.128.0.0:8889",
      "http://101.64.0.1:8889",
      "http://100.64.0.256:8889",
      "http://100.64.0.1:8888",
      "http://100.64.0.1",
      "http://user:pass@100.64.0.1:8889",
      "http://100.64.0.1:8889/loop",
      "http://100.64.0.1:8889?url=evil",
      "http://100.64.0.1:8889#evil",
      "http://relay.example:8889",
      "http://100.64.0.1.attacker.example:8889",
      "http://[::ffff:100.64.0.1]:8889",
      "http://1681915905:8889",
    ]) {
      state.heartbeats[key] = heartbeat({ url });
      await hydrateVideoFleet();
      expect(selectVideoHost()).toBeUndefined();
    }
  });

  test("missing fleet specs and heartbeats mean no selection", async () => {
    await hydrateVideoFleet();
    expect(selectVideoHost()).toBeUndefined();

    state.fleet = fleetJson({ "relay-a": "unused-a" });
    state.heartbeats["infra-kv:video-relay:connections:relay-a"] = null;
    await hydrateVideoFleet();
    expect(liveVideoNodes()).toEqual([]);
    expect(selectVideoHost()).toBeUndefined();
  });

  test("periodic reconciliation removes an expired relay", async () => {
    state.fleet = fleetJson({ "relay-a": "unused-a" });
    const key = "infra-kv:video-relay:connections:relay-a";
    state.heartbeats[key] = heartbeat();
    await hydrateVideoFleet();
    expect(liveVideoNodes()).toHaveLength(1);

    state.heartbeats[key] = null;
    expect(intervalCallbacks).toHaveLength(1);
    await intervalCallbacks[0]();
    expect(liveVideoNodes()).toEqual([]);
    expect(selectVideoHost()).toBeUndefined();
  });

  test("ready events reconcile after a subscription gap", async () => {
    state.fleet = fleetJson({ "relay-a": "unused-a" });
    const key = "infra-kv:video-relay:connections:relay-a";
    state.heartbeats[key] = heartbeat();
    await hydrateVideoFleet();
    expect(liveVideoNodes()).toHaveLength(1);

    state.heartbeats[key] = null;
    await Promise.all([...readyHandlers].map((reconcile) => reconcile()));
    expect(liveVideoNodes()).toEqual([]);
  });
});
