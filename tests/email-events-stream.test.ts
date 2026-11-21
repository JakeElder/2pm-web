import { beforeEach, describe, expect, mock, test } from "bun:test";

import { traceSampleBucket } from "../src/lib/trace-sampling";
import { configWith } from "./mocks/config";
import { memory, provider } from "./tracing";

mock.module("../src/lib/config", () => ({ config: configWith({}) }));
mock.module("../src/lib/db", () => ({ appDb: {} }));

type Notify = (payload: string) => void;
type Snapshot = {
  id: string;
  address: string;
  state: string;
  verificationState: string;
  resendInSeconds?: number;
} | null;

let subscriber: Notify | undefined;
let subscriptionKey: string | undefined;
let hydrate: ((snapshot: Snapshot) => void) | undefined;
let snapshot: Snapshot;

let subscriptionChannel: string | undefined;
mock.module("../src/lib/email-events-bus", () => ({
  EMAIL_STATUS_CHANNEL: "2pm-web:email-status",
  keyedStatusChannel: (sessionKey: string) =>
    `2pm-web:email-status:k:${sessionKey}`,
  emailEventKey: (sessionId: string) => `key-${sessionId}`,
  listenEmailEvent: async (channel: string, cb: Notify, key?: string) => {
    subscriber = cb;
    subscriptionKey = key;
    subscriptionChannel = channel;
    return { unlisten: async () => {} };
  },
}));

mock.module("../src/lib/email-delivery", () => ({
  EmailDelivery: {
    latestForSession: async () => {
      return await new Promise<Snapshot>((resolve) => {
        hydrate = resolve;
      }).then(() => snapshot);
    },
  },
}));

const { createEmailEventStream, reconcileDelayMs } =
  await import("../src/lib/email-events-stream");

const SESSION_ID = "019a1f2e-0000-7e5f-8a9b-0c1d2e3f4a5b";
const EMAIL_ID = "019a1f2e-3333-7e5f-8a9b-0c1d2e3f4a5b";
const OTHER_EMAIL_ID = "019a1f2e-3333-7e5f-8a9b-0c1d2e3f4a5c";

beforeEach(() => {
  memory.reset();
});

const readChunks = async (
  reader: ReadableStreamDefaultReader<Uint8Array>,
  count: number,
): Promise<string[]> => {
  const chunks: string[] = [];
  for (let i = 0; i < count; i++) {
    const result = await Promise.race([
      reader.read(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("read timeout")), 2000),
      ),
    ]);
    chunks.push(new TextDecoder().decode(result.value as Uint8Array));
  }
  return chunks;
};

describe("email stream startup", () => {
  test("buffers a transition that lands during snapshot hydration", async () => {
    snapshot = {
      id: EMAIL_ID,
      address: "jake@example.com",
      state: "sending",
      verificationState: "idle",
      resendInSeconds: 45,
    };
    const stream = createEmailEventStream(
      SESSION_ID,
      new AbortController().signal,
    )!;
    const reader = stream.getReader();

    // The subscription exists before snapshot hydration resolves.
    await new Promise<void>((resolve) => {
      const wait = () => (subscriber ? resolve() : setTimeout(wait, 1));
      wait();
    });
    subscriber!(
      JSON.stringify({
        sessionKey: `key-${SESSION_ID}`,
        emailId: EMAIL_ID,
        state: "sent",
      }),
    );

    hydrate!(snapshot);
    const chunks = await readChunks(reader, 2);

    expect(subscriptionKey).toBe(`key-${SESSION_ID}`);
    expect(subscriptionChannel).toBe(
      `2pm-web:email-status:k:key-${SESSION_ID}`,
    );
    // Buffered replay carries the transition rank without reverting the snapshot.
    expect(chunks).toEqual([
      `data: ${JSON.stringify({
        state: "sending",
        verificationState: "idle",
        address: "jake@example.com",
        resendInSeconds: 45,
      })}\n\n`,
      `data: ${JSON.stringify({
        state: "sent",
        verificationState: "idle",
      })}\n\n`,
    ]);
    await reader.cancel();
    await provider.forceFlush();
    const span = memory
      .getFinishedSpans()
      .find((candidate) => candidate.name === "email.stream");
    expect(span).toBeDefined();
    expect(span!.attributes).toMatchObject({
      "telemetry.class": "interactive",
      "telemetry.sample.bucket": traceSampleBucket(SESSION_ID),
    });
  });

  test("drops buffered notifications for a superseded send", async () => {
    snapshot = {
      id: EMAIL_ID,
      address: "jake@example.com",
      state: "sending",
      verificationState: "idle",
    };
    const stream = createEmailEventStream(
      SESSION_ID,
      new AbortController().signal,
    )!;
    const reader = stream.getReader();

    await new Promise<void>((resolve) => {
      const wait = () => (subscriber ? resolve() : setTimeout(wait, 1));
      wait();
    });
    subscriber!(
      JSON.stringify({
        sessionKey: `key-${SESSION_ID}`,
        emailId: OTHER_EMAIL_ID,
        state: "sent",
      }),
    );

    hydrate!(snapshot);
    const chunks = await readChunks(reader, 1);
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toContain('"sending"');
    reader.cancel();
  });
});

describe("reconcileDelayMs", () => {
  test("jitters the target within +/-25 percent", () => {
    for (let i = 0; i < 50; i++) {
      const delay = reconcileDelayMs(60_000);
      expect(delay).toBeGreaterThanOrEqual(45_000);
      expect(delay).toBeLessThanOrEqual(75_000);
    }
  });
});
