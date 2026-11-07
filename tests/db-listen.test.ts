import { EventEmitter } from "node:events";

import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { Client as PgClient } from "pg";

import { configWith } from "./mocks/config";
import { makeLogger } from "./mocks/log";

const { Logger, logs } = makeLogger();

mock.module("../src/lib/config", () => ({ config: configWith() }));
mock.module("../src/lib/log", () => ({ Logger }));

const { createListen } = await import("../src/lib/db/listen");

const CHANNEL = "email_status";

// The pg Client surface createListen touches: notification/error events,
// connect/query/end. connectGate holds the handshake open to test joins
// against an in-flight open.
const makeClient = (
  connectError: Error | null,
  connectGate: Promise<void> | null,
) => {
  const events = new EventEmitter();
  const client = {
    queries: [] as string[],
    ended: false,
    on: (event: string, cb: (...args: unknown[]) => void) => {
      events.on(event, cb);
      return client;
    },
    off: (event: string, cb: (...args: unknown[]) => void) => {
      events.off(event, cb);
      return client;
    },
    emit: (event: string, arg: unknown) => {
      events.emit(event, arg);
    },
    connect: async () => {
      if (connectGate) {
        await connectGate;
      }
      if (connectError) {
        throw connectError;
      }
    },
    query: async (text: string) => {
      client.queries.push(text);
    },
    end: async () => {
      client.ended = true;
    },
  };
  return client;
};

let clients: ReturnType<typeof makeClient>[];
let connectErrors: (Error | null)[];
let connectGate: Promise<void> | null;
let listen: ReturnType<typeof createListen>;

beforeEach(() => {
  clients = [];
  connectErrors = [];
  connectGate = null;
  logs.length = 0;
  listen = createListen(() => {
    const client = makeClient(connectErrors.shift() ?? null, connectGate);
    connectGate = null;
    clients.push(client);
    return client as unknown as PgClient;
  }, 5);
});

describe("createListen", () => {
  test("shares one connection across subscribers and fans out delivery", async () => {
    const a: string[] = [];
    const b: string[] = [];
    const subA = await listen(CHANNEL, (p) => a.push(p));
    const subB = await listen(CHANNEL, (p) => b.push(p));
    expect(clients).toHaveLength(1);
    expect(clients[0].queries).toEqual([`LISTEN ${CHANNEL}`]);

    clients[0].emit("notification", { channel: CHANNEL, payload: "n1" });
    expect(a).toEqual(["n1"]);
    expect(b).toEqual(["n1"]);

    await subA.unlisten();
    clients[0].emit("notification", { channel: CHANNEL, payload: "n2" });
    expect(a).toEqual(["n1"]);
    expect(b).toEqual(["n1", "n2"]);

    await subB.unlisten();
    expect(clients[0].queries).toEqual([
      `LISTEN ${CHANNEL}`,
      `UNLISTEN ${CHANNEL}`,
    ]);
    expect(clients[0].ended).toBe(true);
  });

  test("keeps the connection until the last subscriber unsubscribes", async () => {
    const subA = await listen(CHANNEL, () => {});
    const subB = await listen(CHANNEL, () => {});
    await subA.unlisten();
    expect(clients).toHaveLength(1);
    expect(clients[0].ended).toBe(false);
    expect(clients[0].queries).toEqual([`LISTEN ${CHANNEL}`]);

    await subB.unlisten();
    expect(clients[0].queries).toEqual([
      `LISTEN ${CHANNEL}`,
      `UNLISTEN ${CHANNEL}`,
    ]);
    expect(clients[0].ended).toBe(true);

    await listen(CHANNEL, () => {});
    expect(clients).toHaveLength(2);
    expect(clients[1].queries).toEqual([`LISTEN ${CHANNEL}`]);
  });

  test("ignores other channels, missing payloads, and throwing subscribers", async () => {
    const got: string[] = [];
    await listen(CHANNEL, () => {
      throw new Error("subscriber boom");
    });
    await listen(CHANNEL, (p) => got.push(p));
    clients[0].emit("notification", { channel: "other", payload: "nope" });
    clients[0].emit("notification", { channel: CHANNEL });
    clients[0].emit("notification", { channel: CHANNEL, payload: "yes" });
    expect(got).toEqual(["yes"]);
  });

  test("routes keyed payloads once without scanning other sessions", async () => {
    let decodes = 0;
    const keyedListen = createListen(
      () => {
        const client = makeClient(null, null);
        clients.push(client);
        return client as unknown as PgClient;
      },
      5,
      (payload) => {
        decodes++;
        return JSON.parse(payload).sessionId as string;
      },
    );
    const a: string[] = [];
    const b: string[] = [];
    const all: string[] = [];
    const subA = await keyedListen(CHANNEL, (p) => a.push(p), "session-a");
    const subB = await keyedListen(CHANNEL, (p) => b.push(p), "session-b");
    const subAll = await keyedListen(CHANNEL, (p) => all.push(p));

    clients[0].emit("notification", {
      channel: CHANNEL,
      payload: JSON.stringify({ sessionId: "session-a", state: "delivered" }),
    });
    expect(a).toHaveLength(1);
    expect(b).toHaveLength(0);
    expect(all).toHaveLength(1);
    expect(decodes).toBe(1);

    clients[0].emit("notification", {
      channel: CHANNEL,
      payload: JSON.stringify({ sessionId: "session-b", state: "delivered" }),
    });
    expect(a).toHaveLength(1);
    expect(b).toHaveLength(1);
    expect(all).toHaveLength(2);
    expect(decodes).toBe(2);

    await subA.unlisten();
    await subB.unlisten();
    expect(clients[0].ended).toBe(false);
    await subAll.unlisten();
    expect(clients[0].ended).toBe(true);
  });

  test("reconnects after a connection error and resumes delivery", async () => {
    const got: string[] = [];
    await listen(CHANNEL, (p) => got.push(p));
    const dead = clients[0];
    dead.emit("error", new Error("connection reset"));
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      name: "database.listener.failed",
      fields: { err: "Error: connection reset" },
    });
    expect(dead.ended).toBe(true);

    await Bun.sleep(30);
    expect(clients).toHaveLength(2);
    expect(clients[1].queries).toEqual([`LISTEN ${CHANNEL}`]);
    clients[1].emit("notification", { channel: CHANNEL, payload: "after" });
    expect(got).toEqual(["after"]);
    expect(logs.at(-1)).toMatchObject({
      name: "database.listener.reconnected",
    });
  });

  test("survives an initial connect failure and delivers after retry", async () => {
    connectErrors = [new Error("db down")];
    const got: string[] = [];
    const sub = await listen(CHANNEL, (p) => got.push(p));
    expect(clients).toHaveLength(1);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ name: "database.listener.failed" });

    await Bun.sleep(30);
    expect(clients).toHaveLength(2);
    clients[1].emit("notification", { channel: CHANNEL, payload: "late" });
    expect(got).toEqual(["late"]);

    await sub.unlisten();
    expect(clients[1].ended).toBe(true);
  });

  test("drops a pending reconnect when the last subscriber leaves", async () => {
    connectErrors = [new Error("db down")];
    const sub = await listen(CHANNEL, () => {});
    await sub.unlisten();
    await Bun.sleep(30);
    expect(clients).toHaveLength(1);
  });

  test("a late subscriber waits for LISTEN before its promise resolves", async () => {
    let release!: () => void;
    connectGate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const first = listen(CHANNEL, () => {});
    let secondDone = false;
    const second = listen(CHANNEL, () => {}).then(() => {
      secondDone = true;
    });
    await Bun.sleep(10);
    expect(secondDone).toBe(false);
    release();
    await Promise.all([first, second]);
    expect(secondDone).toBe(true);
    expect(clients).toHaveLength(1);
    expect(clients[0].queries).toEqual([`LISTEN ${CHANNEL}`]);
  });

  test("unlisten is idempotent", async () => {
    const sub = await listen(CHANNEL, () => {});
    await sub.unlisten();
    await sub.unlisten();
    expect(clients[0].queries).toEqual([
      `LISTEN ${CHANNEL}`,
      `UNLISTEN ${CHANNEL}`,
    ]);
    expect(clients[0].ended).toBe(true);
  });
});
