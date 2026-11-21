import { EventEmitter } from "node:events";

import { beforeEach, describe, expect, mock, test } from "bun:test";

import { configWith } from "./mocks/config";

mock.module("../src/lib/config", () => ({ config: configWith({}) }));

class FakeValkey extends EventEmitter {
  static instances: FakeValkey[] = [];
  static failConnect = false;
  static failPublish = false;
  published: { channel: string; payload: string }[] = [];
  subscribed: string[] = [];

  constructor() {
    super();
    FakeValkey.instances.push(this);
  }
  async connect() {
    if (FakeValkey.failConnect) {
      throw new Error("test connect failure");
    }
  }
  async subscribe(channel: string) {
    this.subscribed.push(channel);
  }
  async unsubscribe(channel: string) {
    this.subscribed = this.subscribed.filter((c) => c !== channel);
  }
  async publish(channel: string, payload: string) {
    if (FakeValkey.failPublish) {
      throw new Error("test publish failure");
    }
    this.published.push({ channel, payload });
  }
  disconnect() {}
}

mock.module("iovalkey", () => ({ Valkey: FakeValkey }));

const {
  EMAIL_STATUS_CHANNEL,
  emailEventKey,
  listenEmailEvent,
  publishEmailEvent,
  resetEmailEventsBus,
} = await import("../src/lib/email-events-bus");

beforeEach(() => {
  FakeValkey.instances = [];
  FakeValkey.failConnect = false;
  FakeValkey.failPublish = false;
  resetEmailEventsBus();
});

describe("Valkey email events bus", () => {
  test("fans channel messages out to the matching keyed subscriber only", async () => {
    const received: string[] = [];
    const otherReceived: string[] = [];
    const sessionA = "019a1f2e-0000-7e5f-8a9b-0c1d2e3f4a5b";
    const sessionB = "019a1f2e-0000-7e5f-8a9b-0c1d2e3f4a5c";
    const keyA = emailEventKey(sessionA);
    const keyB = emailEventKey(sessionB);

    await listenEmailEvent(
      EMAIL_STATUS_CHANNEL,
      (p) => otherReceived.push(p),
      keyB,
    );
    const subscription = await listenEmailEvent(
      EMAIL_STATUS_CHANNEL,
      (p) => received.push(p),
      keyA,
    );

    const subscriber = FakeValkey.instances[0];
    expect(subscriber.subscribed).toEqual([EMAIL_STATUS_CHANNEL]);
    subscriber.emit(
      "message",
      EMAIL_STATUS_CHANNEL,
      JSON.stringify({ sessionKey: keyA, emailId: "e1", state: "sent" }),
    );

    expect(received).toHaveLength(1);
    expect(otherReceived).toHaveLength(0);
    await subscription.unlisten();
  });

  test("one dedicated subscriber connection serves concurrent subscribers", async () => {
    const key = emailEventKey("019a1f2e-0000-7e5f-8a9b-0c1d2e3f4a5b");
    const first = await listenEmailEvent(EMAIL_STATUS_CHANNEL, () => {}, key);
    const second = await listenEmailEvent(EMAIL_STATUS_CHANNEL, () => {}, key);

    expect(FakeValkey.instances).toHaveLength(1);

    await second.unlisten();
    expect(FakeValkey.instances[0].subscribed).toEqual([EMAIL_STATUS_CHANNEL]);
    await first.unlisten();
    // The last unlisten releases the dedicated connection.
    expect(FakeValkey.instances[0].listenerCount("message")).toBe(0);
  });

  test("publishes the payload verbatim on the channel", async () => {
    const payload = JSON.stringify({
      sessionKey: emailEventKey("019a1f2e-0000-7e5f-8a9b-0c1d2e3f4a5b"),
      emailId: "e1",
      state: "delivered",
    });
    await publishEmailEvent(EMAIL_STATUS_CHANNEL, payload);

    const publisher = FakeValkey.instances[0];
    expect(publisher.published).toEqual([
      { channel: EMAIL_STATUS_CHANNEL, payload },
    ]);
  });

  test("a failed publish retries, stays at-most-once, and never throws", async () => {
    const payload = JSON.stringify({
      sessionKey: "k",
      emailId: "e",
      state: "sent",
    });
    FakeValkey.failPublish = true;
    await expect(
      publishEmailEvent(EMAIL_STATUS_CHANNEL, payload),
    ).resolves.toBeUndefined();

    FakeValkey.failPublish = false;
    await publishEmailEvent(EMAIL_STATUS_CHANNEL, payload);
    const publisher = FakeValkey.instances[0];
    expect(publisher.published).toEqual([
      { channel: EMAIL_STATUS_CHANNEL, payload },
    ]);
  });

  test("reconnects and resubscribes after a failed open", async () => {
    const key = emailEventKey("019a1f2e-0000-7e5f-8a9b-0c1d2e3f4a5b");
    FakeValkey.failConnect = true;
    const subscription = await listenEmailEvent(
      EMAIL_STATUS_CHANNEL,
      () => {},
      key,
    );
    FakeValkey.failConnect = false;

    // The first open fails and the bus schedules a one-second retry.
    await new Promise((resolve) => setTimeout(resolve, 1_300));
    expect(FakeValkey.instances.length).toBeGreaterThanOrEqual(2);
    expect(FakeValkey.instances.at(-1)!.subscribed).toEqual([
      EMAIL_STATUS_CHANNEL,
    ]);

    await subscription.unlisten();
  });
});
