import { beforeEach, describe, expect, mock, test } from "bun:test";

let storedValue: number;
let reads: number;
let pollInterval: number;

mock.module("../src/lib/config", () => ({
  config: {
    get COUNTER_POLL_INTERVAL() {
      return pollInterval;
    },
  },
}));
mock.module("../src/lib/counter", () => ({
  Counter: {
    get: () => {
      reads += 1;
      return Promise.resolve(storedValue);
    },
  },
}));
mock.module("../src/lib/db", () => ({ appDb: {} }));

const { createCounterEventStream, resetCounterPoll } =
  await import("../src/lib/counter-stream");

const readValue = async (
  reader: ReadableStreamDefaultReader<Uint8Array>,
  timeoutMs = 2000,
): Promise<number> => {
  const result = await Promise.race([
    reader.read(),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("read timeout")), timeoutMs),
    ),
  ]);
  return JSON.parse(
    new TextDecoder()
      .decode(result.value)
      .replace(/^data: /, "")
      .trim(),
  ).value as number;
};

beforeEach(() => {
  storedValue = 0;
  reads = 0;
  pollInterval = 5;
  resetCounterPoll();
});

describe("counter SSE stream", () => {
  test("delivers the current value and later changes to all subscribers", async () => {
    storedValue = 5;
    const abort = new AbortController();
    const stream = createCounterEventStream(abort.signal);
    const reader = stream.getReader();

    expect(await readValue(reader)).toBe(5);

    storedValue = 7;
    expect(await readValue(reader)).toBe(7);

    abort.abort();
    expect((await reader.read()).done).toBe(true);
  });

  test("shares one poll across concurrent subscribers", async () => {
    pollInterval = 60_000;
    storedValue = 5;

    const first = createCounterEventStream(new AbortController().signal);
    const firstReader = first.getReader();
    expect(await readValue(firstReader)).toBe(5);

    const second = createCounterEventStream(new AbortController().signal);
    const secondReader = second.getReader();
    expect(await readValue(secondReader)).toBe(5);

    expect(reads).toBe(1);

    await firstReader.cancel();
    await secondReader.cancel();
  });

  test("cleans up when the client cancels the stream", async () => {
    storedValue = 1;
    const stream = createCounterEventStream(new AbortController().signal);
    const reader = stream.getReader();
    await readValue(reader);

    await reader.cancel();

    expect((await reader.read()).done).toBe(true);
  });
});
