import { createHmac } from "node:crypto";

import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

import type { Db } from "../src/lib/db";
import { VERIFICATION_MAX_ATTEMPTS } from "../src/lib/schemas";
import { configWith } from "./mocks/config";

mock.module("../src/lib/config", () => ({ config: configWith({}) }));

const EMAIL_STATUS_CHANNEL = "2pm-web:email-status";
const keyedStatusChannel = (sessionKey: string): string =>
  `${EMAIL_STATUS_CHANNEL}:k:${sessionKey}`;
const emailEventKey = (sessionId: string): string =>
  createHmac("sha256", "test-token").update(sessionId).digest("hex");

let published: { channel: string; payload: string }[] = [];
let failPublish: boolean;

mock.module("../src/lib/email-events-bus", () => ({
  EMAIL_STATUS_CHANNEL,
  keyedStatusChannel,
  emailEventKey,
  publishEmailEvent: (channel: string, payload: string): Promise<void> => {
    if (failPublish) {
      return Promise.reject(new Error("bus unavailable"));
    }
    published.push({ channel, payload });
    return Promise.resolve();
  },
}));

const { EmailDelivery } = await import("../src/lib/email-delivery");

const SESSION_ID = "019a1f2e-0000-7e5f-8a9b-0c1d2e3f4a5b";
const EMAIL_ID = "019a1f2e-3333-7e5f-8a9b-0c1d2e3f4a5b";

let outcome: "applied" | "stale" | "unknown";
let resultSessionId: string | null;
let statements: SQL[];
let failExecute: boolean;
let snapshotRows: {
  id: string;
  address: string;
  state: string;
  createdAt: Date;
  attempts: number;
  consumedAt: Date | null;
}[];

const fakeDb = {
  execute: (statement: SQL) => {
    statements.push(statement);
    return failExecute
      ? Promise.reject(new Error("boom"))
      : Promise.resolve({
          rows: [{ outcome, sessionId: resultSessionId }],
        });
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
  resultSessionId = SESSION_ID;
  statements = [];
  failExecute = false;
  snapshotRows = [];
  published = [];
  failPublish = false;
});

describe("EmailDelivery.recordEvent", () => {
  test("applies the transition in one atomic statement and returns the session", async () => {
    const at = new Date("2026-10-25T12:00:00Z");
    expect(await EmailDelivery.recordEvent(fakeDb, EMAIL_ID, "sent", at)).toBe(
      "applied",
    );

    const query = statementQuery();
    expect(statements).toHaveLength(1);
    expect(query.sql).toContain("UPDATE emails");
    expect(query.sql).toContain("FROM transition");
    expect(query.sql).toContain("AS outcome");
    expect(query.sql).toContain("AS session_id");
    expect(query.sql).not.toContain("pg_notify");
    expect(query.sql).not.toContain("FOR UPDATE");
    expect(query.sql).not.toContain("BEGIN");
    expect(query.params).toContain("sent");
    expect(query.params).toContain(at);
  });

  test("publishes the keyed notification after commit, without raw session ids", async () => {
    await EmailDelivery.recordEvent(
      fakeDb,
      EMAIL_ID,
      "delivered",
      new Date("2026-10-25T12:00:00Z"),
    );

    expect(published).toHaveLength(1);
    expect(published[0].channel).toBe(
      keyedStatusChannel(emailEventKey(SESSION_ID)),
    );
    const payload = JSON.parse(published[0].payload) as {
      sessionKey: string;
      emailId: string;
      state: string;
    };
    expect(payload).toEqual({
      sessionKey: emailEventKey(SESSION_ID),
      emailId: EMAIL_ID,
      state: "delivered",
    });
    expect(published[0].payload).not.toContain(SESSION_ID);
  });

  test("stale and unknown transitions never publish", async () => {
    outcome = "stale";
    await EmailDelivery.recordEvent(fakeDb, EMAIL_ID, "failed", new Date());
    expect(published).toHaveLength(0);

    outcome = "unknown";
    resultSessionId = null;
    await EmailDelivery.recordEvent(fakeDb, EMAIL_ID, "sent", new Date());
    expect(published).toHaveLength(0);
  });

  test("a transition without a session id applies but cannot publish", async () => {
    resultSessionId = null;
    expect(
      await EmailDelivery.recordEvent(fakeDb, EMAIL_ID, "sent", new Date()),
    ).toBe("applied");
    expect(published).toHaveLength(0);
  });

  test("a failed publish does not fail the applied transition", async () => {
    failPublish = true;
    expect(
      await EmailDelivery.recordEvent(fakeDb, EMAIL_ID, "sent", new Date()),
    ).toBe("applied");
    expect(published).toHaveLength(0);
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
        createdAt: new Date(Date.now() - 120_000),
        attempts: 0,
        consumedAt: null,
      },
    ];
    expect(await EmailDelivery.latestForSession(fakeDb, SESSION_ID)).toEqual({
      id: EMAIL_ID,
      address: "jake@example.com",
      state: "sending",
      verificationState: "idle",
      resendInSeconds: 0,
    });
    snapshotRows = [
      {
        id: EMAIL_ID,
        address: "jake@example.com",
        state: "sent",
        createdAt: new Date(Date.now() - 120_000),
        attempts: 1,
        consumedAt: null,
      },
    ];
    expect(
      (await EmailDelivery.latestForSession(fakeDb, SESSION_ID))
        ?.verificationState,
    ).toBe("idle");
    snapshotRows = [
      {
        id: EMAIL_ID,
        address: "jake@example.com",
        state: "sent",
        createdAt: new Date(Date.now() - 120_000),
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
        createdAt: new Date(Date.now() - 120_000),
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

  test("hydrates the resend cooldown and permits retry after failure", async () => {
    snapshotRows = [
      {
        id: EMAIL_ID,
        address: "jake@example.com",
        state: "sent",
        createdAt: new Date(),
        attempts: 0,
        consumedAt: null,
      },
    ];
    expect(
      (await EmailDelivery.latestForSession(fakeDb, SESSION_ID))
        ?.resendInSeconds,
    ).toBeGreaterThan(0);
    snapshotRows = [{ ...snapshotRows[0], state: "failed" }];
    expect(
      (await EmailDelivery.latestForSession(fakeDb, SESSION_ID))
        ?.resendInSeconds,
    ).toBe(0);
  });
});
