import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

mock.module("../src/lib/db", () => ({ appDb: null }));
mock.module("../src/lib/log", () => ({
  Logger: { event: () => undefined },
}));

const incrbyCalls: { key: string; delta: number }[] = [];
let kvTotal: string | null;
let failNextGet: boolean;
const kv = {
  get: async (key: string) => {
    if (failNextGet) {
      failNextGet = false;
      throw new Error("test get failure");
    }
    incrbyCalls.push({ key, delta: 0 });
    return kvTotal;
  },
  incrby: async (key: string, delta: number) => {
    incrbyCalls.push({ key, delta });
    return Number(kvTotal ?? 0);
  },
};
mock.module("../src/lib/valkey", () => ({ appValkey: () => kv }));

const { Hearts } = await import("../src/lib/hearts");
const { AppError } = await import("../src/lib/errors");
import type { Db } from "../src/lib/db";
import type { HeartState } from "../src/lib/hearts";

// Drizzle-chain fakes: selects resolve from a queue in call order, chain
// arguments are captured, and SQL fragments render through PgDialect so
// the contracts (predicate, deltas) are asserted.
let selectResults: Record<string, unknown>[][];
let selectWheres: SQL[];
let updateCalls: { set: unknown; where: SQL }[];
let updateRows: Record<string, unknown>[];
let failNextUpdate: boolean;

const dialect = new PgDialect();
const renderSql = (fragment: SQL) => dialect.sqlToQuery(fragment);

const selectFrom = () => ({
  from: () => ({
    where: (whereArg: SQL) => {
      selectWheres.push(whereArg);
      return Promise.resolve(selectResults.shift() ?? []);
    },
  }),
});

const db = {
  select: () => selectFrom(),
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
} as unknown as Db;

const kvWrites = () => incrbyCalls.filter((c) => c.delta !== 0);

beforeEach(() => {
  incrbyCalls.length = 0;
  kvTotal = null;
  failNextGet = false;
  selectResults = [];
  selectWheres = [];
  updateCalls = [];
  updateRows = [];
  failNextUpdate = false;
});

describe("Hearts", () => {
  test("a sessionless snapshot reads the total from kv only", async () => {
    kvTotal = "41";
    expect(await Hearts.snapshot(db)).toEqual({ total: 41, hearted: false });
    expect(selectWheres).toEqual([]);
    expect(kvWrites()).toEqual([]);
  });

  test("a snapshot with a live hearted session reports both", async () => {
    kvTotal = "7";
    selectResults = [[{ heartGiven: true }]];
    expect(await Hearts.snapshot(db, "session-id")).toEqual({
      total: 7,
      hearted: true,
    });
    expect(renderSql(selectWheres[0]).sql).toContain('"expires_at" > ');
  });

  test("an unknown or expired session snapshots unhearted", async () => {
    kvTotal = "3";
    selectResults = [[]];
    expect(await Hearts.snapshot(db, "session-id")).toEqual({
      total: 3,
      hearted: false,
    });
  });

  test("a snapshot falls back to the db total when kv fails", async () => {
    failNextGet = true;
    selectResults = [[{ value: 9 }]];
    expect(await Hearts.snapshot(db)).toEqual({ total: 9, hearted: false });
  });

  test("a give transition bumps the kv tally and claims the flip", async () => {
    updateRows = [{ heartGiven: true }];
    kvTotal = "7";
    expect(await Hearts.set(db, "session-id", true)).toEqual({
      total: 7,
      hearted: true,
    });
    expect(updateCalls[0].set).toEqual({ heartGiven: true });
    const claim = renderSql(updateCalls[0].where);
    expect(claim.sql).toContain('"id" = ');
    expect(claim.sql).toContain('"heart_given" <> ');
    expect(claim.params).toEqual(["session-id", true]);
    expect(kvWrites()).toEqual([{ key: "2pm-web:hearts-total", delta: 1 }]);
  });

  test("a take transition flips back with a negative delta", async () => {
    updateRows = [{ heartGiven: false }];
    kvTotal = "4";
    expect(await Hearts.set(db, "session-id", false)).toEqual({
      total: 4,
      hearted: false,
    });
    expect(updateCalls[0].set).toEqual({ heartGiven: false });
    expect(renderSql(updateCalls[0].where).params).toEqual([
      "session-id",
      false,
    ]);
    expect(kvWrites()).toEqual([{ key: "2pm-web:hearts-total", delta: -1 }]);
  });

  test("a repeated give compensates the optimistic bump", async () => {
    updateRows = [];
    kvTotal = "6";
    expect(await Hearts.set(db, "session-id", true)).toEqual({
      total: 6,
      hearted: true,
    });
    expect(kvWrites()).toEqual([
      { key: "2pm-web:hearts-total", delta: 1 },
      { key: "2pm-web:hearts-total", delta: -1 },
    ]);
  });

  test("a repeated take compensates the optimistic bump", async () => {
    updateRows = [];
    kvTotal = "5";
    expect(await Hearts.set(db, "session-id", false)).toEqual({
      total: 5,
      hearted: false,
    });
    expect(kvWrites()).toEqual([
      { key: "2pm-web:hearts-total", delta: -1 },
      { key: "2pm-web:hearts-total", delta: 1 },
    ]);
  });

  test("an update failure rolls the bump back and surfaces a database error", async () => {
    failNextUpdate = true;
    await expect(Hearts.set(db, "session-id", true)).rejects.toBeInstanceOf(
      AppError,
    );
    expect(kvWrites()).toEqual([
      { key: "2pm-web:hearts-total", delta: 1 },
      { key: "2pm-web:hearts-total", delta: -1 },
    ]);
  });
});
