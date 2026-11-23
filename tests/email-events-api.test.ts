import { SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

import { emails, type EmailState, STATE_RANK } from "../src/lib/db/schema";
import { runWithSession } from "../src/lib/session-request";
import { traceSampleBucket } from "../src/lib/trace-sampling";
import { configWith } from "./mocks/config";
import { makeLogger } from "./mocks/log";
import { memory } from "./tracing";

const SESSION_ID = "019a1f2e-0000-7e5f-8a9b-0c1d2e3f4a5b";
const EMAIL_ID = "019a1f2e-3333-7e5f-8a9b-0c1d2e3f4a5b";
const OTHER_EMAIL_ID = "019a1f2e-4444-7e5f-8a9b-0c1d2e3f4a5b";
const TAG = `2pm-web:verification:${EMAIL_ID}`;
const eventKey = (sessionId: string) => `key-${sessionId}`;
const LIVE = { expiresAt: new Date(Date.now() + 86_400_000) };

let sessionInserts: Record<string, unknown>[];
let txRows: { state: string; sessionId: string }[];
let txWhereParams: unknown[][];
let updateSets: Record<string, unknown>[];
let notifies: unknown[];
let snapshotRows: {
  id: string;
  address: string;
  state: string;
  createdAt: Date;
  attempts: number;
  consumedAt: Date | null;
}[];
let transactionError: Error | null;
let listenGate: Promise<void> | null;
let unlistenCount: number;
const streamListeners = new Set<(payload: string) => void>();
const notify = (payload: string) => {
  for (const cb of streamListeners) {
    cb(payload);
  }
};

const { Logger, logs } = makeLogger({ traceSpans: true });

mock.module("../src/lib/config", () => ({
  config: configWith({
    EMAIL_EVENTS_BEARER_AUTH_TOKEN: "test-token",
    MAIL_PRODUCER_URL: "http://test-mailer",
    MAIL_PRODUCER_BEARER_AUTH_TOKEN: "test-token",
    // Fast safety reconciliation keeps the missed-notification test quick.
    EMAIL_EVENTS_RECONCILE_INTERVAL_MS: 200,
  }),
}));
mock.module("../src/lib/log", () => ({ Logger }));
const { flushEmailEvents } = await import("../src/lib/email-delivery-batch");
// Real Session and EmailDelivery run against this fake drizzle surface.
const fakeDb = {
  execute: (statement: SQL) => {
    notifies.push(statement);
    const query = new PgDialect().sqlToQuery(statement);
    txWhereParams.push(query.params);
    if (transactionError) {
      return Promise.reject(transactionError);
    }
    const params = query.params;
    if (Array.isArray(params[0])) {
      const ids = params[0] as string[];
      const states = params[1] as EmailState[];
      return Promise.resolve({
        rows: ids.map((id, index) => {
          const incoming = states[index];
          const current = txRows[0]?.state as EmailState | undefined;
          const outcome = current
            ? STATE_RANK[incoming] > STATE_RANK[current]
              ? "applied"
              : "stale"
            : "unknown";
          return {
            id,
            outcome,
            sessionId:
              outcome === "applied" ? (txRows[0]?.sessionId ?? null) : null,
          };
        }),
      });
    }
    const incoming = query.params[1] as EmailState;
    const current = txRows[0]?.state as EmailState | undefined;
    const result = current
      ? STATE_RANK[incoming] > STATE_RANK[current]
        ? "applied"
        : "stale"
      : "unknown";
    return Promise.resolve({
      rows: [
        {
          outcome: result,
          sessionId: result === "applied" ? SESSION_ID : null,
        },
      ],
    });
  },
  insert: () => ({
    values: (values: Record<string, unknown>) => {
      sessionInserts.push(values);
      return {
        onConflictDoNothing: () => Promise.resolve(),
        returning: () => Promise.resolve([{ id: SESSION_ID }]),
      };
    },
  }),
  select: () => ({
    from: (table: unknown) =>
      table === emails
        ? {
            innerJoin: () => ({
              innerJoin: () => ({
                where: () => ({
                  orderBy: () => ({
                    limit: () => Promise.resolve(snapshotRows),
                  }),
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
};
mock.module("../src/lib/db", () => ({ appDb: fakeDb }));
mock.module("../src/lib/email-events-bus", () => ({
  EMAIL_STATUS_CHANNEL: "2pm-web:email-status",
  keyedStatusChannel: (sessionKey: string) =>
    `2pm-web:email-status:k:${sessionKey}`,
  emailEventKey: eventKey,
  publishEmailEvent: () => Promise.resolve(),
  listenEmailEvent: async (_channel: string, cb: (payload: string) => void) => {
    // Simulate one shared subscription fanning out to every live stream.
    streamListeners.add(cb);
    if (listenGate) {
      await listenGate;
    }
    return {
      unlisten: () => {
        streamListeners.delete(cb);
        unlistenCount++;
        return Promise.resolve();
      },
    };
  },
}));

const { handleInternalEmailEvent, receiveEmailEvent } =
  await import("../src/lib/email-events-http");
const { GET, POST } = await import("../src/pages/_api/api/email-events");

const post = (body: unknown, token = "test-token", traceparent?: string) =>
  receiveEmailEvent(
    new Request("http://test/api/email-events", {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        ...(traceparent ? { traceparent } : {}),
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

const valid = { tag: TAG, event: "sent", at: "2026-10-25T12:00:00Z" };

beforeEach(() => {
  sessionInserts = [];
  txRows = [];
  txWhereParams = [];
  updateSets = [];
  notifies = [];
  snapshotRows = [];
  transactionError = null;
  listenGate = null;
  unlistenCount = 0;
  streamListeners.clear();
  logs.length = 0;
  memory.reset();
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
    await flushEmailEvents();
    expect(txWhereParams[0][0]).toEqual([EMAIL_ID]);
    const transition = new PgDialect().sqlToQuery(notifies[0] as SQL);
    expect(transition.params[1]).toEqual(["delivered"]);
    expect(transition.params[2]).toContainEqual(
      new Date("2026-10-25T12:00:00Z"),
    );
    expect(notifies).toHaveLength(1);
    // Transition persistence is atomic; publication is the bus's post-commit job.
    expect(transition.sql).not.toContain("pg_notify");
    expect(transition.sql).toContain("AS session_id");
  });

  test("batches distinct ids in one statement", async () => {
    txRows = [{ state: "sending", sessionId: SESSION_ID }];
    await post(valid);
    await post({
      ...valid,
      tag: `2pm-web:verification:${OTHER_EMAIL_ID}`,
    });
    await flushEmailEvents();

    expect(notifies).toHaveLength(1);
    const transition = new PgDialect().sqlToQuery(notifies[0] as SQL);
    expect(transition.params[0]).toEqual([EMAIL_ID, OTHER_EMAIL_ID]);
    expect(transition.params[1]).toEqual(["delivered", "delivered"]);
  });

  test("preserves sequential ordering for repeated ids", async () => {
    txRows = [{ state: "sending", sessionId: SESSION_ID }];
    await post(valid);
    await post({
      ...valid,
      event: "failed",
      at: "2026-10-25T12:00:01Z",
    });
    await flushEmailEvents();

    expect(notifies).toHaveLength(2);
    const transitions = notifies.map(
      (statement) => new PgDialect().sqlToQuery(statement as SQL).params,
    );
    expect(transitions.map((params) => params[1])).toEqual([
      "delivered",
      "failed",
    ]);
    expect(transitions[1]).toContainEqual(new Date("2026-10-25T12:00:01Z"));
  });

  test("continues traceparent in a SERVER span with correlated logs", async () => {
    const traceId = "4bf92f3577b34da6a3ce929d0e0e4736";
    const parentSpanId = "00f067aa0ba902b7";
    txRows = [{ state: "sending", sessionId: SESSION_ID }];

    await post(valid, "test-token", `00-${traceId}-${parentSpanId}-01`);

    const span = memory
      .getFinishedSpans()
      .find((s) => s.name === "POST /api/email-events");
    expect(span).toBeDefined();
    expect(span!.kind).toBe(SpanKind.SERVER);
    expect(span!.parentSpanContext).toMatchObject({
      traceId,
      spanId: parentSpanId,
    });
    expect(span!.attributes).toMatchObject({
      "http.request.method": "POST",
      "http.route": "/api/email-events",
      "url.path": "/api/email-events",
      "http.response.status_code": 204,
    });
    expect(span!.attributes["telemetry.class"]).toBeUndefined();
    expect(span!.attributes["telemetry.sample.bucket"]).toBeUndefined();
  });

  test("answers stale redeliveries 204 and unknown tags 204 after flush", async () => {
    txRows = [{ state: "delivered", sessionId: SESSION_ID }];
    expect((await post(valid)).status).toBe(204);
    await flushEmailEvents();
    expect(updateSets).toHaveLength(0);
    txRows = [];
    expect((await post(valid)).status).toBe(204);
    await flushEmailEvents();
    expect(logs.at(-1)).toMatchObject({
      level: "warn",
      fields: {
        "event.name": "email.delivery.rejected",
        reason: "unknown_tag",
      },
    });
  });

  test("maps a database failure to a correlated generic 500 after flush", async () => {
    transactionError = new Error("db down");
    const res = await post(valid);
    expect(res.status).toBe(204);
    await flushEmailEvents();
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

describe("internal email event listener", () => {
  test("routes only exact POST webhook requests", async () => {
    const request = (method: string, path: string) =>
      new Request(`http://test${path}`, { method });

    expect(
      (await handleInternalEmailEvent(request("POST", "/api/email-events")))
        .status,
    ).toBe(401);
    expect(
      (await handleInternalEmailEvent(request("GET", "/api/email-events")))
        .status,
    ).toBe(404);
    expect(
      (await handleInternalEmailEvent(request("POST", "/api/email-events/")))
        .status,
    ).toBe(404);
    expect(
      (await handleInternalEmailEvent(request("POST", "/other"))).status,
    ).toBe(404);
  });
});

describe("public email event listener", () => {
  test("does not accept delivery webhooks", async () => {
    const res = await POST(
      new Request("http://test/api/email-events", { method: "POST" }),
    );
    expect(res.status).toBe(404);
  });
});

describe("GET /api/email-events", () => {
  const get = () =>
    GET(
      new Request("http://test/api/email-events", {
        headers: { cookie: `2pm_session_id=${SESSION_ID}` },
      }),
    );

  test("sets a durable session cookie before streaming", async () => {
    const res = await GET(new Request("http://test/api/email-events"));
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain(
      `2pm_session_id=${SESSION_ID}`,
    );
    expect(res.headers.get("content-type")).toBe("text/event-stream");
    const reader = res.body!.getReader();
    expect(new TextDecoder().decode((await reader.read()).value)).toBe(
      'data: {"state":"idle","verificationState":"idle","resendInSeconds":0}\n\n',
    );
    expect((await reader.read()).done).toBe(true);
  });

  test("creates a missing session with the detected request locale", async () => {
    const res = await runWithSession({ id: undefined, locale: "th" }, () =>
      GET(new Request("http://test/api/email-events")),
    );
    expect(res.status).toBe(200);
    expect(sessionInserts).toHaveLength(1);
    expect(sessionInserts[0]).toMatchObject({ locale: "th" });
    await res.body?.cancel();
  });

  test("streams the snapshot and closes on a terminal state", async () => {
    snapshotRows = [
      {
        id: EMAIL_ID,
        address: "jake@example.com",
        state: "delivered",
        createdAt: new Date(0),
        attempts: 1,
        consumedAt: null,
      },
    ];
    const res = await get();
    expect(res.headers.get("content-type")).toBe("text/event-stream");
    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    const chunk = await reader.read();
    expect(dec.decode(chunk.value)).toBe(
      'data: {"state":"delivered","verificationState":"idle","address":"jake@example.com","resendInSeconds":0}\n\n',
    );
    expect((await reader.read()).done).toBe(true);
    const spans = memory.getFinishedSpans();
    const span = spans.find((s) => s.name === "GET /api/email-events");
    const stream = spans.find((s) => s.name === "email.stream");
    const snapshot = spans.find(
      (s) => s.name === "email.stream.initial_snapshot",
    );
    expect(span).toBeDefined();
    expect(span!.kind).toBe(SpanKind.SERVER);
    expect(span!.attributes).toMatchObject({
      "http.request.method": "GET",
      "http.route": "/api/email-events",
      "url.path": "/api/email-events",
      "http.response.status_code": 200,
    });
    expect(stream?.parentSpanContext).toBeUndefined();
    expect(stream?.spanContext().traceId).not.toBe(span?.spanContext().traceId);
    expect(snapshot?.parentSpanContext?.spanId).toBe(
      stream?.spanContext().spanId,
    );
    expect(snapshot?.attributes).toMatchObject({
      "telemetry.class": "interactive",
      "telemetry.sample.bucket": traceSampleBucket(SESSION_ID),
    });
  });

  test("pushes live notifies for the tracked send only", async () => {
    snapshotRows = [
      {
        id: EMAIL_ID,
        address: "jake@example.com",
        state: "sending",
        createdAt: new Date(0),
        attempts: 1,
        consumedAt: null,
      },
    ];
    const res = await get();
    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    // The snapshot chunk proves LISTEN and hydration both completed.
    const first = await reader.read();
    expect(dec.decode(first.value)).toBe(
      'data: {"state":"sending","verificationState":"idle","address":"jake@example.com","resendInSeconds":0}\n\n',
    );
    const note = (emailId: string, sessionId = SESSION_ID) =>
      JSON.stringify({
        sessionKey: eventKey(sessionId),
        emailId,
        state: "sent",
      });
    notify(note("some-other-email"));
    notify(note(EMAIL_ID, "some-other-session"));
    notify(note(EMAIL_ID));
    const second = await reader.read();
    expect(dec.decode(second.value)).toBe(
      'data: {"state":"sent","verificationState":"idle"}\n\n',
    );
    notify(
      JSON.stringify({
        sessionKey: eventKey(SESSION_ID),
        emailId: EMAIL_ID,
        state: "delivered",
      }),
    );
    const third = await reader.read();
    expect(dec.decode(third.value)).toBe(
      'data: {"state":"delivered","verificationState":"idle"}\n\n',
    );
    expect((await reader.read()).done).toBe(true);
  });

  test("replays a terminal notification received during hydration", async () => {
    let releaseListen!: () => void;
    listenGate = new Promise<void>((resolve) => {
      releaseListen = resolve;
    });
    snapshotRows = [
      {
        id: EMAIL_ID,
        address: "jake@example.com",
        state: "sending",
        createdAt: new Date(0),
        attempts: 0,
        consumedAt: null,
      },
    ];
    const res = await get();
    const reader = res.body!.getReader();
    const dec = new TextDecoder();

    notify(
      JSON.stringify({
        sessionKey: eventKey(SESSION_ID),
        emailId: EMAIL_ID,
        state: "delivered",
      }),
    );
    releaseListen();

    expect(dec.decode((await reader.read()).value)).toBe(
      'data: {"state":"sending","verificationState":"idle","address":"jake@example.com","resendInSeconds":0}\n\n',
    );
    expect(dec.decode((await reader.read()).value)).toBe(
      'data: {"state":"delivered","verificationState":"idle"}\n\n',
    );
    expect((await reader.read()).done).toBe(true);
  });

  test("reconciles a missed terminal notification from PostgreSQL", async () => {
    snapshotRows = [
      {
        id: EMAIL_ID,
        address: "jake@example.com",
        state: "sent",
        createdAt: new Date(0),
        attempts: 1,
        consumedAt: null,
      },
    ];
    const res = await get();
    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    expect(dec.decode((await reader.read()).value)).toBe(
      'data: {"state":"sent","verificationState":"idle","address":"jake@example.com","resendInSeconds":0}\n\n',
    );

    snapshotRows = [{ ...snapshotRows[0], state: "delivered" }];
    // One jittered reconcile cycle at a 200ms target.
    await Bun.sleep(400);

    expect(dec.decode((await reader.read()).value)).toBe(
      'data: {"state":"delivered","verificationState":"idle","address":"jake@example.com","resendInSeconds":0}\n\n',
    );
    expect((await reader.read()).done).toBe(true);
  }, 10_000);

  test("cleans up when the browser cancels the stream", async () => {
    snapshotRows = [
      {
        id: EMAIL_ID,
        address: "jake@example.com",
        state: "sending",
        createdAt: new Date(0),
        attempts: 0,
        consumedAt: null,
      },
    ];
    const res = await get();
    const reader = res.body!.getReader();
    await reader.read();

    await reader.cancel();

    expect((await reader.read()).done).toBe(true);
    await Bun.sleep(10);
    expect(unlistenCount).toBe(1);
    expect(streamListeners.size).toBe(0);
  });

  test("fans one shared notify out to only the owning session's stream", async () => {
    snapshotRows = [
      {
        id: EMAIL_ID,
        address: "jake@example.com",
        state: "sending",
        createdAt: new Date(0),
        attempts: 0,
        consumedAt: null,
      },
    ];
    const own = await GET(
      new Request("http://test/api/email-events", {
        headers: { cookie: `2pm_session_id=${SESSION_ID}` },
      }),
    );
    const other = await GET(
      new Request("http://test/api/email-events", {
        headers: {
          cookie: "2pm_session_id=019a1f2e-9999-7e5f-8a9b-0c1d2e3f4a5b",
        },
      }),
    );
    const ownReader = own.body!.getReader();
    const otherReader = other.body!.getReader();
    const dec = new TextDecoder();
    // Both snapshots prove both streams subscribed and hydrated.
    await ownReader.read();
    await otherReader.read();

    notify(
      JSON.stringify({
        sessionKey: eventKey(SESSION_ID),
        emailId: EMAIL_ID,
        state: "sent",
      }),
    );
    expect(dec.decode((await ownReader.read()).value)).toBe(
      'data: {"state":"sent","verificationState":"idle"}\n\n',
    );
    const otherChunk = await Promise.race([
      otherReader.read().then((r) => (r.done ? "closed" : dec.decode(r.value))),
      Bun.sleep(25).then(() => "silent"),
    ]);
    expect(otherChunk).toBe("silent");

    await ownReader.cancel();
    await otherReader.cancel();
    await Bun.sleep(10);
    expect(unlistenCount).toBe(2);
    expect(streamListeners.size).toBe(0);
  });

  test("cleans up LISTEN when aborted during startup", async () => {
    let releaseListen!: () => void;
    listenGate = new Promise<void>((resolve) => {
      releaseListen = resolve;
    });
    snapshotRows = [
      {
        id: EMAIL_ID,
        address: "jake@example.com",
        state: "sending",
        createdAt: new Date(0),
        attempts: 0,
        consumedAt: null,
      },
    ];
    const abort = new AbortController();
    const res = await GET(
      new Request("http://test/api/email-events", {
        signal: abort.signal,
        headers: { cookie: `2pm_session_id=${SESSION_ID}` },
      }),
    );
    const reader = res.body!.getReader();

    abort.abort();
    releaseListen();
    await Bun.sleep(0);

    expect((await reader.read()).done).toBe(true);
    expect(unlistenCount).toBe(1);
  });

  test("limits concurrent streams per session and releases capacity", async () => {
    snapshotRows = [
      {
        id: EMAIL_ID,
        address: "jake@example.com",
        state: "sent",
        createdAt: new Date(0),
        attempts: 1,
        consumedAt: null,
      },
    ];
    const responses = await Promise.all([get(), get(), get()]);
    expect(responses.map((response) => response.status)).toEqual([
      200, 200, 200,
    ]);
    expect((await get()).status).toBe(429);

    await Promise.all(responses.map((response) => response.body!.cancel()));
    const reopened = await get();
    expect(reopened.status).toBe(200);
    await reopened.body!.cancel();
  });

  test("returns an idle snapshot when the session has no send row", async () => {
    snapshotRows = [];
    const res = await get();
    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    const chunk = await reader.read();
    expect(dec.decode(chunk.value)).toBe(
      'data: {"state":"idle","verificationState":"idle","resendInSeconds":0}\n\n',
    );
    expect((await reader.read()).done).toBe(true);
  });
});
