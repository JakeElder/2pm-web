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

  test("serializes concurrent increments before database execution", async () => {
    let active = 0;
    let maxActive = 0;
    const concurrentDatabase = {
      insert: () => ({
        values: (values: { value: number }) => ({
          onConflictDoUpdate: () => ({
            returning: async () => {
              active += 1;
              maxActive = Math.max(maxActive, active);
              await new Promise((resolve) => setTimeout(resolve, 1));
              storedValue = hasRow ? storedValue + 1 : values.value;
              hasRow = true;
              active -= 1;
              return [{ value: storedValue }];
            },
          }),
        }),
      }),
    } as unknown as Db;

    const results = await Promise.all(
      Array.from({ length: 20 }, () => Counter.increment(concurrentDatabase)),
    );

    expect(results).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(maxActive).toBe(1);
  });

  test("continues the queue after a failed increment", async () => {
    let shouldFail = true;
    const failingDatabase = {
      insert: () => ({
        values: (values: { value: number }) => ({
          onConflictDoUpdate: () => ({
            returning: async () => {
              if (shouldFail) {
                shouldFail = false;
                throw new Error("test increment failure");
              }
              storedValue = hasRow ? storedValue + 1 : values.value;
              hasRow = true;
              return [{ value: storedValue }];
            },
          }),
        }),
      }),
    } as unknown as Db;

    await expect(Counter.increment(failingDatabase)).rejects.toThrow();
    expect(await Counter.increment(failingDatabase)).toBe(1);
  });
});
