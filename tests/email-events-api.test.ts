import { beforeEach, describe, expect, mock, test } from "bun:test";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { emails } from "../src/lib/db/schema";
import { EVENTS, type EventName } from "../src/lib/events";

const SESSION_ID = "019a1f2e-0000-7e5f-8a9b-0c1d2e3f4a5b";
const EMAIL_ID = "019a1f2e-3333-7e5f-8a9b-0c1d2e3f4a5b";
const TAG = `2pm-web:verification:${EMAIL_ID}`;
const LIVE = { expiresAt: new Date(Date.now() + 86_400_000) };

let txRows: { state: string; sessionId: string }[];
let txWhereParams: unknown[][];
let updateSets: Record<string, unknown>[];
let notifies: unknown[];
let snapshotRows: { id: string; state: string }[];
let notify: ((payload: string) => void) | null;
let transactionError: Error | null;
let logs: { level: string; fields: Record<string, unknown>; msg: string }[];

// Field supersets: module mocks can leak across files in one bun process,
// so a factory must satisfy every consumer if it wins the registry.
mock.module("../src/lib/config", () => ({
  config: {
    EMAIL_EVENTS_BEARER_AUTH_TOKEN: "test-token",
    COOKIE_SECURE: true,
    MAILER_URL: "http://test-mailer",
    MAIL_PRODUCER_BEARER_AUTH_TOKEN: "test-token",
    LOG_LEVEL: "info",
  },
}));
mock.module("../src/lib/log", () => ({
  Logger: class {
    static debug(): void {}
    static info(): void {}
    static warn(): void {}
    static error(): void {}
    static event(name: EventName, fields: object): void {
      const def = EVENTS[name];
      logs.push({
        level: def.level,
        fields: { "event.name": name, ...fields },
        msg: def.message,
      });
    }
  },
}));
// The real Session and EmailDelivery run against this fake drizzle
// surface; lib/session and lib/email-delivery are never mocked.
mock.module("../src/lib/db", () => ({
  db: {
    select: () => ({
      from: (table: unknown) =>
        table === emails
          ? {
              innerJoin: () => ({
                where: () => ({
                  orderBy: () => ({
                    limit: () => Promise.resolve(snapshotRows),
                  }),
                }),
              }),
            }
          : { where: () => Promise.resolve([LIVE]) },
    }),
    transaction: (cb: (tx: unknown) => Promise<unknown>) =>
      transactionError
        ? Promise.reject(transactionError)
        : cb({
            select: () => ({
              from: () => ({
                innerJoin: () => ({
                  where: (w: unknown) => {
                    txWhereParams.push(
                      new PgDialect().sqlToQuery(w as SQL).params,
                    );
                    return { for: () => Promise.resolve(txRows) };
                  },
                }),
              }),
            }),
            update: () => ({
              set: (s: Record<string, unknown>) => ({
                where: () => {
                  updateSets.push(s);
                  return Promise.resolve();
                },
              }),
            }),
            execute: (s: unknown) => {
              notifies.push(s);
              return Promise.resolve();
            },
          }),
  },
  listen: (_channel: string, cb: (payload: string) => void) => {
    notify = cb;
    return Promise.resolve({ unlisten: () => Promise.resolve() });
  },
}));

const { POST, GET } = await import("../src/pages/_api/api/email-events");

const post = (body: unknown, token = "test-token") =>
  POST(
    new Request("http://test/api/email-events", {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

const valid = { tag: TAG, event: "sent", at: "2026-10-25T12:00:00Z" };

beforeEach(() => {
  txRows = [];
  txWhereParams = [];
  updateSets = [];
  notifies = [];
  snapshotRows = [];
  notify = null;
  transactionError = null;
  logs = [];
});

describe("POST /api/email-events", () => {
  test("rejects a bad token with 401", async () => {
    expect((await post(valid, "wrong")).status).toBe(401);
    expect(updateSets).toHaveLength(0);
  });

  test("rejects malformed bodies with 400", async () => {
    expect((await post({})).status).toBe(400);
    expect((await post({ ...valid, tag: "other:verification:x" })).status).toBe(
      400,
    );
    expect((await post({ ...valid, event: "sending" })).status).toBe(400);
    expect((await post({ ...valid, at: "not-a-date" })).status).toBe(400);
    expect((await post("not json")).status).toBe(400);
    expect(updateSets).toHaveLength(0);
  });

  test("applies a forward event with 204, id parsed from the tag", async () => {
    txRows = [{ state: "sending", sessionId: SESSION_ID }];
    const res = await post(valid);
    expect(res.status).toBe(204);
    expect(txWhereParams).toEqual([[EMAIL_ID]]);
    expect(updateSets).toEqual([
      { state: "sent", stateAt: new Date("2026-10-25T12:00:00Z") },
    ]);
    expect(notifies).toHaveLength(1);
  });

  test("answers stale redeliveries 204 and unknown tags 404", async () => {
    txRows = [{ state: "sent", sessionId: SESSION_ID }];
    expect((await post(valid)).status).toBe(204);
    expect(updateSets).toHaveLength(0);
    txRows = [];
    expect((await post(valid)).status).toBe(404);
    expect(logs.at(-1)).toMatchObject({
      level: "warn",
      fields: {
        "event.name": "email.delivery.rejected",
        reason: "unknown_tag",
      },
    });
  });

  test("maps a database failure to a correlated generic 500", async () => {
    transactionError = new Error("db down");
    const res = await post(valid);
    expect(res.status).toBe(500);
    expect(logs[0]).toMatchObject({
      level: "error",
      fields: {
        "event.name": "server.request.failed",
        code: "DB_OPERATION_FAILED",
        operation: "email-delivery.record-event",
      },
    });
  });
});

describe("GET /api/email-events", () => {
  const get = () =>
    GET(
      new Request("http://test/api/email-events", {
        headers: { cookie: `2pm_session_id=${SESSION_ID}` },
      }),
    );

  test("streams the snapshot and closes on a terminal state", async () => {
    snapshotRows = [{ id: EMAIL_ID, state: "sent" }];
    const res = await get();
    expect(res.headers.get("content-type")).toBe("text/event-stream");
    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    const chunk = await reader.read();
    expect(dec.decode(chunk.value)).toBe('data: {"state":"sent"}\n\n');
    expect((await reader.read()).done).toBe(true);
  });

  test("pushes live notifies for the tracked send only", async () => {
    snapshotRows = [{ id: EMAIL_ID, state: "sending" }];
    const res = await get();
    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    // the snapshot chunk arriving proves listen+snapshot completed
    const first = await reader.read();
    expect(dec.decode(first.value)).toBe('data: {"state":"sending"}\n\n');
    const note = (emailId: string, sessionId = SESSION_ID) =>
      JSON.stringify({ sessionId, emailId, state: "sent" });
    notify!(note("some-other-email"));
    notify!(note(EMAIL_ID, "some-other-session"));
    notify!(note(EMAIL_ID));
    const second = await reader.read();
    expect(dec.decode(second.value)).toBe('data: {"state":"sent"}\n\n');
    expect((await reader.read()).done).toBe(true);
  });

  test("closes immediately when the session has no send row", async () => {
    snapshotRows = [];
    const res = await get();
    const reader = res.body!.getReader();
    expect((await reader.read()).done).toBe(true);
  });
});
