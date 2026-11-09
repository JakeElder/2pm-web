import { beforeEach, describe, expect, mock, test } from "bun:test";

import { configWith } from "./mocks/config";

mock.module("../src/lib/config", () => ({ config: configWith() }));

type Command = { op: "get" | "incrby"; key: string; by?: number };

const commands: Command[] = [];
let storedValue: number | null;
let failNextIncrby: boolean;

class FakeValkey {
  async get(key: string): Promise<string | null> {
    commands.push({ op: "get", key });
    return storedValue === null ? null : String(storedValue);
  }
  async incrby(key: string, by: number): Promise<number> {
    commands.push({ op: "incrby", key, by });
    if (failNextIncrby) {
      failNextIncrby = false;
      throw new Error("test incrby failure");
    }
    storedValue = (storedValue ?? 0) + by;
    return storedValue;
  }
  on() {
    return this;
  }
}

mock.module("iovalkey", () => ({ Valkey: FakeValkey }));

const { Counter } = await import("../src/lib/counter");

beforeEach(() => {
  commands.length = 0;
  storedValue = null;
  failNextIncrby = false;
});

describe("Counter", () => {
  test("reads zero when the hit-count key is absent", async () => {
    expect(await Counter.get()).toBe(0);
    expect(commands).toEqual([{ op: "get", key: "2pm-web:hit-count" }]);
  });

  test("reads the stored hit-count value", async () => {
    storedValue = 41;
    expect(await Counter.get()).toBe(41);
  });

  test("coalesces concurrent increments into one INCRBY delta", async () => {
    await Promise.all(
      Array.from({ length: 20 }, () => Counter.increment()),
    );

    expect(await Counter.get()).toBe(20);
    expect(commands).toEqual([
      { op: "incrby", key: "2pm-web:hit-count", by: 20 },
      { op: "get", key: "2pm-web:hit-count" },
    ]);
  });

  test("preserves increments across successive flushes", async () => {
    await Counter.increment();
    await Counter.increment();

    expect(await Counter.get()).toBe(2);
    expect(commands.filter((c) => c.op === "incrby")).toEqual([
      { op: "incrby", key: "2pm-web:hit-count", by: 1 },
      { op: "incrby", key: "2pm-web:hit-count", by: 1 },
    ]);
  });

  test("restores and retries a failed batch", async () => {
    failNextIncrby = true;

    await Counter.increment();
    await Counter.increment();

    expect(await Counter.get()).toBe(2);
    expect(commands.filter((c) => c.op === "incrby")).toEqual([
      { op: "incrby", key: "2pm-web:hit-count", by: 1 },
      { op: "incrby", key: "2pm-web:hit-count", by: 2 },
    ]);
  });
});
