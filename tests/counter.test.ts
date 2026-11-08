import { beforeEach, describe, expect, mock, test } from "bun:test";

import type { Db } from "../src/lib/db";
import { configWith } from "./mocks/config";

mock.module("../src/lib/config", () => ({ config: configWith() }));

const { Counter } = await import("../src/lib/counter");

let storedValue: number;
let hasRow: boolean;
let batches: number[];

const database = {
  select: () => ({
    from: () => ({
      where: () => Promise.resolve(hasRow ? [{ value: storedValue }] : []),
    }),
  }),
  insert: () => ({
    values: (values: { value: number }) => ({
      onConflictDoUpdate: () => {
        storedValue = hasRow ? storedValue + values.value : values.value;
        hasRow = true;
        batches.push(values.value);
        return Promise.resolve([]);
      },
    }),
  }),
} as unknown as Db;

beforeEach(() => {
  storedValue = 0;
  hasRow = false;
  batches = [];
});

describe("Counter", () => {
  test("reads zero when the hit counter row is absent", async () => {
    expect(await Counter.get(database)).toBe(0);
  });

  test("reads the stored hit counter value", async () => {
    storedValue = 41;
    hasRow = true;
    expect(await Counter.get(database)).toBe(41);
  });

  test("coalesces concurrent increments into one delta", async () => {
    await Promise.all(
      Array.from({ length: 20 }, () => Counter.increment(database)),
    );

    expect(await Counter.get(database)).toBe(20);
    expect(batches).toEqual([20]);
  });

  test("preserves increments across successive flushes", async () => {
    await Counter.increment(database);
    await Counter.increment(database);

    expect(await Counter.get(database)).toBe(2);
    expect(batches).toEqual([1, 1]);
  });

  test("restores and retries a failed batch", async () => {
    let attempts = 0;
    const failingDatabase = {
      select: database.select,
      insert: () => ({
        values: (values: { value: number }) => ({
          onConflictDoUpdate: () => {
            attempts += 1;
            if (attempts === 1) {
              return Promise.reject(new Error("test flush failure"));
            }
            storedValue = hasRow ? storedValue + values.value : values.value;
            hasRow = true;
            return Promise.resolve([]);
          },
        }),
      }),
    } as unknown as Db;

    await Counter.increment(failingDatabase);
    await Counter.increment(failingDatabase);

    expect(attempts).toBe(2);
    expect(await Counter.get(failingDatabase)).toBe(2);
  });
});
