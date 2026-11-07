import { beforeEach, describe, expect, test } from "bun:test";

import { Counter } from "../src/lib/counter";
import type { Db } from "../src/lib/db";

let storedValue: number;
let hasRow: boolean;

const database = {
  select: () => ({
    from: () => ({
      where: () => Promise.resolve(hasRow ? [{ value: storedValue }] : []),
    }),
  }),
  insert: () => ({
    values: (values: { value: number }) => ({
      onConflictDoUpdate: () => ({
        returning: () => {
          storedValue = hasRow ? storedValue + 1 : values.value;
          hasRow = true;
          return Promise.resolve([{ value: storedValue }]);
        },
      }),
    }),
  }),
} as unknown as Db;

beforeEach(() => {
  storedValue = 0;
  hasRow = false;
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

  test("atomically inserts and then increments the hit counter row", async () => {
    expect(await Counter.increment(database)).toBe(1);
    expect(await Counter.increment(database)).toBe(2);
  });
});
