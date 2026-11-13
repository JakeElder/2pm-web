import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, mock, test } from "bun:test";

mock.module("../src/lib/db", () => ({ appDb: null }));

const { Hearts } = await import("../src/lib/hearts");
const { AppError } = await import("../src/lib/errors");
import type { Db } from "../src/lib/db";
import type { HeartState } from "../src/lib/hearts";

// Drizzle-chain fakes: selects resolve from a queue in call order, chain
// arguments are captured, and SQL fragments render through PgDialect so
// the contracts (predicate, deltas, upsert expression) are asserted.
let selectResults: Record<string, unknown>[][];
let selectCalls: number;
let selectWheres: SQL[];
let updateCalls: { set: unknown; where: SQL }[];
let updateRows: Record<string, unknown>[];
let insertCalls: { values: unknown; conflict: unknown }[];
let upsertTotal: number;
let failNextUpdate: boolean;

const dialect = new PgDialect();
const renderSql = (fragment: SQL) => dialect.sqlToQuery(fragment);

const selectFrom = () => ({
  from: () => ({
    where: (whereArg: SQL) => {
      selectCalls += 1;
      selectWheres.push(whereArg);
      return Promise.resolve(selectResults.shift() ?? []);
    },
  }),
});

const tx = {
  update: () => ({
    set: (setArg: unknown) => ({
      where: (whereArg: SQL) => ({
        returning: () => {
          updateCalls.push({ set: setArg, where: whereArg });
          if (failNextUpdate) {
            failNextUpdate = false;
            return Promise.reject(new Error("test update failure"));
          }
          return Promise.resolve(updateRows);
        },
      }),
    }),
  }),
  insert: () => ({
    values: (valuesArg: unknown) => ({
      onConflictDoUpdate: (conflictArg: unknown) => ({
        returning: () => {
          insertCalls.push({ values: valuesArg, conflict: conflictArg });
          return Promise.resolve([{ value: upsertTotal }]);
        },
      }),
    }),
  }),
  select: () => selectFrom(),
};

const db = {
  select: () => selectFrom(),
  transaction: (fn: (t: typeof tx) => Promise<HeartState>) => fn(tx),
} as unknown as Db;

beforeEach(() => {
  selectResults = [];
  selectCalls = 0;
  selectWheres = [];
  updateCalls = [];
  updateRows = [];
  insertCalls = [];
  upsertTotal = 0;
  failNextUpdate = false;
});

describe("Hearts", () => {
  test("a sessionless snapshot reads the total only", async () => {
    selectResults = [[{ value: 41 }]];
    expect(await Hearts.snapshot(db)).toEqual({ total: 41, hearted: false });
    expect(selectCalls).toBe(1);
  });

  test("a snapshot with a live hearted session reports both", async () => {
    selectResults = [[{ heartGiven: true }], [{ value: 7 }]];
    expect(await Hearts.snapshot(db, "session-id")).toEqual({
      total: 7,
      hearted: true,
    });
    expect(renderSql(selectWheres[0]).sql).toContain('"expires_at" > ');
  });

  test("an unknown or expired session snapshots unhearted", async () => {
    selectResults = [[], [{ value: 3 }]];
    expect(await Hearts.snapshot(db, "session-id")).toEqual({
      total: 3,
      hearted: false,
    });
  });

  test("a give transition claims the flip and seeds the delta", async () => {
    updateRows = [{ heartGiven: true }];
    upsertTotal = 7;
    expect(await Hearts.set(db, "session-id", true)).toEqual({
      total: 7,
      hearted: true,
    });
    expect(updateCalls[0].set).toEqual({ heartGiven: true });
    const claim = renderSql(updateCalls[0].where);
    expect(claim.sql).toContain('"id" = ');
    expect(claim.sql).toContain('"heart_given" <> ');
    expect(claim.params).toEqual(["session-id", true]);
    expect(insertCalls[0].values).toEqual({ id: "hearts", value: 1 });
    const increment = renderSql(
      (insertCalls[0].conflict as { set: { value: SQL } }).set.value,
    );
    expect(increment.sql).toContain('"value" + excluded.value');
  });

  test("a take transition flips back with a negative delta", async () => {
    updateRows = [{ heartGiven: false }];
    upsertTotal = 4;
    expect(await Hearts.set(db, "session-id", false)).toEqual({
      total: 4,
      hearted: false,
    });
    expect(updateCalls[0].set).toEqual({ heartGiven: false });
    expect(renderSql(updateCalls[0].where).params).toEqual([
      "session-id",
      false,
    ]);
    expect(insertCalls[0].values).toEqual({ id: "hearts", value: -1 });
  });

  test("a repeated give is a no-op read", async () => {
    selectResults = [[{ value: 6 }]];
    expect(await Hearts.set(db, "session-id", true)).toEqual({
      total: 6,
      hearted: true,
    });
    expect(insertCalls).toEqual([]);
  });

  test("a repeated take is a no-op read", async () => {
    selectResults = [[{ value: 5 }]];
    expect(await Hearts.set(db, "session-id", false)).toEqual({
      total: 5,
      hearted: false,
    });
    expect(insertCalls).toEqual([]);
  });

  test("store failures surface as database errors", async () => {
    failNextUpdate = true;
    await expect(Hearts.set(db, "session-id", true)).rejects.toBeInstanceOf(
      AppError,
    );
  });
});
