import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

import type { Db } from "../src/lib/db";
import { VERIFICATION_MAX_ATTEMPTS } from "../src/lib/schemas";
import { configWith } from "./mocks/config";

mock.module("../src/lib/config", () => ({ config: configWith({}) }));

const { EmailDelivery } = await import("../src/lib/email-delivery");

const SESSION_ID = "019a1f2e-0000-7e5f-8a9b-0c1d2e3f4a5b";
const EMAIL_ID = "019a1f2e-3333-7e5f-8a9b-0c1d2e3f4a5b";

let outcome: "applied" | "stale" | "unknown";
let statements: SQL[];
let failExecute: boolean;
let snapshotRows: {
  id: string;
  address: string;
  state: string;
  attempts: number;
  consumedAt: Date | null;
}[];

const fakeDb = {
  execute: (statement: SQL) => {
    statements.push(statement);
    return failExecute
      ? Promise.reject(new Error("boom"))
      : Promise.resolve({ rows: [{ outcome }] });
  },
  select: () => ({
    from: () => ({
      innerJoin: () => ({
        innerJoin: () => ({
          where: () => ({
            orderBy: () => ({ limit: () => Promise.resolve(snapshotRows) }),
          }),
        }),
      }),
    }),
  }),
} as unknown as Db;

const statementQuery = () =>
  new PgDialect().sqlToQuery(statements.at(-1) as SQL);

beforeEach(() => {
  outcome = "applied";
  statements = [];
  failExecute = false;
  snapshotRows = [];
});

describe("EmailDelivery.recordEvent", () => {
  test("applies sent without publishing an intermediate notification", async () => {
    const at = new Date("2026-10-25T12:00:00Z");
    expect(
      await EmailDelivery.recordEvent(fakeDb, EMAIL_ID, "sent", at),
    ).toBe("applied");

    const query = statementQuery();
    expect(statements).toHaveLength(1);
    expect(query.sql).toContain("UPDATE emails");
    expect(query.sql).toMatch(/CASE WHEN \$\d+ IN \([^)]+\)\s+AND \$\d+\s+THEN pg_notify\(/);
    expect(query.sql).toContain("ELSE NULL");
    expect(query.sql).toContain("FROM transition");
    expect(query.sql).toMatch(/'emailId', \$\d+::text/);
    expect(query.sql).toMatch(/'state', \$\d+::text/);
    expect(query.sql).toContain("FROM notification");
    expect(query.sql).not.toContain("FOR UPDATE");
    expect(query.sql).not.toContain("BEGIN");
    expect(query.params).toContain("sent");
    expect(query.params).toContain(at);
  });

  test("records optional provider delivery after producer acceptance", async () => {
    const at = new Date("2026-10-25T12:01:00Z");
    expect(
      await EmailDelivery.recordEvent(fakeDb, EMAIL_ID, "delivered", at),
    ).toBe("applied");

    const query = statementQuery();
    expect(query.sql).toContain("delivered_at");
    expect(query.params).toContain("delivered");
    expect(query.params).toContain(at);
  });

  test("applies failure after acceptance and drops terminal transitions", async () => {
    expect(
      await EmailDelivery.recordEvent(fakeDb, EMAIL_ID, "failed", new Date()),
    ).toBe("applied");

    outcome = "stale";
    expect(
      await EmailDelivery.recordEvent(fakeDb, EMAIL_ID, "failed", new Date()),
    ).toBe("stale");
    expect(
      await EmailDelivery.recordEvent(
        fakeDb,
        EMAIL_ID,
        "delivered",
        new Date(),
      ),
    ).toBe("stale");
  });

  test("retains producer acceptance when a provider outcome arrives first", async () => {
    outcome = "stale";
    const at = new Date("2026-10-25T12:00:00Z");
    expect(await EmailDelivery.recordEvent(fakeDb, EMAIL_ID, "sent", at)).toBe(
      "stale",
    );

    const query = statementQuery();
    expect(query.sql).toContain("stale_acceptance");
    expect(query.sql).toContain("sent_to_producer_at");
    expect(query.params).toContain(at);
    expect(statements).toHaveLength(1);
  });

  test("drops regressive and duplicate redeliveries as stale", async () => {
    outcome = "stale";
    expect(
      await EmailDelivery.recordEvent(fakeDb, EMAIL_ID, "sending", new Date()),
    ).toBe("stale");
    expect(
      await EmailDelivery.recordEvent(fakeDb, EMAIL_ID, "sent", new Date()),
    ).toBe("stale");
  });

  test("reports an unknown tag id", async () => {
    outcome = "unknown";
    expect(
      await EmailDelivery.recordEvent(fakeDb, EMAIL_ID, "sent", new Date()),
    ).toBe("unknown");
  });

  test("translates a statement failure", async () => {
    failExecute = true;
    await expect(
      EmailDelivery.recordEvent(fakeDb, EMAIL_ID, "sent", new Date()),
    ).rejects.toMatchObject({ code: "DB_OPERATION_FAILED" });
  });
});

describe("EmailDelivery.latestForSession", () => {
  test("maps a send snapshot and its verification state, or null", async () => {
    snapshotRows = [
      {
        id: EMAIL_ID,
        address: "jake@example.com",
        state: "sending",
        attempts: 0,
        consumedAt: null,
      },
    ];
    expect(await EmailDelivery.latestForSession(fakeDb, SESSION_ID)).toEqual({
      id: EMAIL_ID,
      address: "jake@example.com",
      state: "sending",
      verificationState: "idle",
    });
    snapshotRows = [
      {
        id: EMAIL_ID,
        address: "jake@example.com",
        state: "sent",
        attempts: 1,
        consumedAt: null,
      },
    ];
    expect(
      (await EmailDelivery.latestForSession(fakeDb, SESSION_ID))
        ?.verificationState,
    ).toBe("incorrect");
    snapshotRows = [
      {
        id: EMAIL_ID,
        address: "jake@example.com",
        state: "sent",
        attempts: VERIFICATION_MAX_ATTEMPTS,
        consumedAt: null,
      },
    ];
    expect(
      (await EmailDelivery.latestForSession(fakeDb, SESSION_ID))
        ?.verificationState,
    ).toBe("locked");
    snapshotRows = [
      {
        id: EMAIL_ID,
        address: "jake@example.com",
        state: "sent",
        attempts: 1,
        consumedAt: new Date(),
      },
    ];
    expect(
      (await EmailDelivery.latestForSession(fakeDb, SESSION_ID))
        ?.verificationState,
    ).toBe("valid");
    snapshotRows = [];
    expect(await EmailDelivery.latestForSession(fakeDb, SESSION_ID)).toBeNull();
  });
});
