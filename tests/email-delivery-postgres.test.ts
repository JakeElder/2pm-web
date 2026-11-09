import { EventEmitter } from "node:events";

import { describe, expect, mock, test } from "bun:test";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

import type { Db } from "../src/lib/db";
import { configWith } from "./mocks/config";

mock.module("../src/lib/config", () => ({ config: configWith({}) }));

const { EMAIL_STATUS_CHANNEL, EmailDelivery } = await import(
  "../src/lib/email-delivery"
);

const SESSION_ID = "019a1f2e-0000-7e5f-8a9b-0c1d2e3f4a5b";
const EMAIL_ID = "019a1f2e-3333-7e5f-8a9b-0c1d2e3f4a5b";
const clients: FakePgClient[] = [];

class FakePgClient extends EventEmitter {
  queries: string[] = [];
  constructor() {
    super();
    clients.push(this);
  }
  async connect() {}
  async query(text: string) {
    this.queries.push(text);
  }
  async end() {}
}

mock.module("pg", () => ({ Client: FakePgClient }));

const { emailEventKey, listenEmailEvent } = await import(
  "../src/lib/email-events-bus"
);

describe("PostgreSQL email events", () => {
  test("notifies in the atomic transition without a second statement", async () => {
    const statements: SQL[] = [];
    const fakeDb = {
      execute: (statement: SQL) => {
        statements.push(statement);
        return Promise.resolve({
          rows: [{ outcome: "applied", sessionId: SESSION_ID }],
        });
      },
    } as unknown as Db;

    expect(
      await EmailDelivery.recordEvent(
        fakeDb,
        EMAIL_ID,
        "delivered",
        new Date("2026-10-25T12:00:00Z"),
      ),
    ).toBe("applied");

    expect(statements).toHaveLength(1);
    const query = new PgDialect().sqlToQuery(statements[0]);
    expect(query.sql).toContain("notification AS");
    expect(query.sql).toContain("pg_notify");
    expect(query.sql).toContain("FROM notification");
    expect(query.params).toContain(EMAIL_STATUS_CHANNEL);
    expect(query.params).toContain(EMAIL_ID);
    expect(query.params).toContain("delivered");
  });

  test("routes PostgreSQL notifications without exposing raw session ids", async () => {
    const received: string[] = [];
    const key = emailEventKey(SESSION_ID);
    const subscription = await listenEmailEvent(
      EMAIL_STATUS_CHANNEL,
      (payload) => received.push(payload),
      key,
    );

    expect(clients).toHaveLength(1);
    expect(clients[0].queries).toEqual([`LISTEN ${EMAIL_STATUS_CHANNEL}`]);
    clients[0].emit("notification", {
      channel: EMAIL_STATUS_CHANNEL,
      payload: JSON.stringify({
        sessionId: SESSION_ID,
        emailId: EMAIL_ID,
        state: "delivered",
      }),
    });

    expect(received).toHaveLength(1);
    expect(JSON.parse(received[0])).toEqual({
      sessionKey: key,
      emailId: EMAIL_ID,
      state: "delivered",
    });
    expect(received[0]).not.toContain(SESSION_ID);
    await subscription.unlisten();
    expect(clients[0].queries).toEqual([
      `LISTEN ${EMAIL_STATUS_CHANNEL}`,
      `UNLISTEN ${EMAIL_STATUS_CHANNEL}`,
    ]);
  });
});
