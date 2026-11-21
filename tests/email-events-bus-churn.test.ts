import { EventEmitter } from "node:events";

import { beforeEach, describe, expect, mock, test } from "bun:test";

import { configWith } from "./mocks/config";

mock.module("../src/lib/config", () => ({ config: configWith({}) }));

type Deferred = { resolve: () => void; promise: Promise<void> };

const defer = (): Deferred => {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { resolve, promise };
};

/** Models iovalkey's per-connection FIFO with per-channel hold control:
 * replies resolve immediately (in order) unless the channel is held. */
class FakeValkey extends EventEmitter {
  static instances: FakeValkey[] = [];
  static held = new Map<string, Deferred>();
  log: { kind: "sub" | "unsub"; channel: string }[] = [];
  subscribed = new Set<string>();

  constructor() {
    super();
    FakeValkey.instances.push(this);
  }
  async connect() {}
  private async op(kind: "sub" | "unsub", channel: string): Promise<void> {
    this.log.push({ kind, channel });
    const gate = FakeValkey.held.get(channel);
    if (gate) {
      await gate.promise;
    }
    if (kind === "sub") {
      this.subscribed.add(channel);
    } else {
      this.subscribed.delete(channel);
    }
  }
  async subscribe(...channels: string[]) {
    for (const channel of channels) {
      await this.op("sub", channel);
    }
  }
  async unsubscribe(channel: string) {
    await this.op("unsub", channel);
  }
  disconnect() {}
}

const hold = (channel: string): Deferred => {
  const gate = defer();
  FakeValkey.held.set(channel, gate);
  return gate;
};

mock.module("iovalkey", () => ({ Valkey: FakeValkey }));

const {
  emailEventKey,
  keyedStatusChannel,
  listenEmailEvent,
  resetEmailEventsBus,
} = await import("../src/lib/email-events-bus");

const channelFor = (sessionId: string): string =>
  keyedStatusChannel(emailEventKey(sessionId));

const A = channelFor("019a1f2e-0001-7e5f-8a9b-0c1d2e3f4a5a");
const B = channelFor("019a1f2e-0002-7e5f-8a9b-0c1d2e3f4a5b");

beforeEach(() => {
  FakeValkey.instances = [];
  FakeValkey.held = new Map();
  resetEmailEventsBus();
});

describe("Valkey email events bus churn", () => {
  test("unlisten racing a held subscribe does not strand re-listened channels", async () => {
    const listenerA = await listenEmailEvent(A, () => {});
    expect(FakeValkey.instances[0].subscribed.has(A)).toBe(true);

    // B's subscribe reply is held in flight; A's last listener leaves now.
    const gate = hold(B);
    const listenerB = listenEmailEvent(B, () => {});
    await new Promise((resolve) => setTimeout(resolve, 0));
    const unlistenA = listenerA.unlisten();
    await new Promise((resolve) => setTimeout(resolve, 0));

    // Server applies commands in order: SUB B (held), UNSUB A (queued).
    gate.resolve();
    await Promise.all([listenerB, unlistenA]);
    const client = FakeValkey.instances[0];
    expect([...client.subscribed].sort()).toEqual([B]);

    // Re-listening A must issue a real SUBSCRIBE despite the churn.
    const listenerA2 = await listenEmailEvent(A, () => {});
    expect(client.subscribed.has(A)).toBe(true);
    const aOps = client.log.filter((op) => op.channel === A);
    expect(aOps.map((op) => op.kind)).toEqual(["sub", "unsub", "sub"]);

    await listenerA2.unlisten();
    await (await listenerB).unlisten();
  });

  test("a failed dynamic subscribe tears down and reconciles via reconnect", async () => {
    const C = channelFor("019a1f2e-0003-7e5f-8a9b-0c1d2e3f4a5c");
    const D = channelFor("019a1f2e-0004-7e5f-8a9b-0c1d2e3f4a5d");
    const listenerC = await listenEmailEvent(C, () => {});
    const first = FakeValkey.instances[0];

    const originalSubscribe = first.subscribe.bind(first);
    first.subscribe = (async (...channels: string[]) => {
      if (channels.includes(D)) {
        throw new Error("subscribe rejected");
      }
      return originalSubscribe(...(channels as [string]));
    }) as typeof first.subscribe;

    const listenerD = await listenEmailEvent(D, () => {});
    expect(first.subscribed.has(D)).toBe(false);

    // The failed client is closed and a reconnect is scheduled (1s); the
    // replacement subscribes every still-desired channel.
    await new Promise((resolve) => setTimeout(resolve, 1_150));
    expect(FakeValkey.instances.length).toBe(2);
    const replacement = FakeValkey.instances.at(-1)!;
    expect(replacement.subscribed.has(C)).toBe(true);
    expect(replacement.subscribed.has(D)).toBe(true);

    await listenerC.unlisten();
    await listenerD.unlisten();
  });

  test("last unlisten cancels a pending reconnect", async () => {
    const channel = channelFor("019a1f2e-0005-7e5f-8a9b-0c1d2e3f4a5e");
    const listener = await listenEmailEvent(channel, () => {});
    const client = FakeValkey.instances[0];

    // Force a connection error to schedule the reconnect timer.
    client.emit("error", new Error("connection dropped"));
    await listener.unlisten();

    const count = FakeValkey.instances.length;
    await new Promise((resolve) => setTimeout(resolve, 1_200));
    expect(FakeValkey.instances.length).toBe(count);
  });
});
