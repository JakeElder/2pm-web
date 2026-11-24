import { SpanKind } from "@opentelemetry/api";
import { beforeEach, describe, expect, mock, test } from "bun:test";
import { Hono } from "hono";
import type { LanguageVariables } from "hono/language";

import { Session, type SessionVariables } from "../src/lib/session";
import { getRequestSession } from "../src/lib/session-request";
import { traceSampleBucket } from "../src/lib/trace-sampling";
import { configWith } from "./mocks/config";
import { memory } from "./tracing";

const VALID_ID = "019a1f2e-3c4d-7e5f-8a9b-0c1d2e3f4a5b";
const MINTED_ID = "019a1f2e-ffff-7e5f-8a9b-0c1d2e3f4a5b";
const NOW = new Date("2026-10-24T00:00:00Z");
const LIVE = { expiresAt: new Date("2026-11-01T00:00:00Z") };
const EXPIRED = { expiresAt: new Date("2026-10-01T00:00:00Z") };

let selectResult: unknown[];
let selectError: Error | null;
let inserted: Record<string, unknown>[];
let updatedLocales: string[];
let hitCounterIncrements: number;

mock.module("../src/lib/config", () => ({
  config: configWith({ COOKIE_SECURE: true, LOG_LEVEL: "info" }),
}));
mock.module("../src/lib/counter", () => ({
  Counter: {
    increment: () => {
      hitCounterIncrements += 1;
      return Promise.resolve();
    },
  },
}));
// Stable module identity with per-test state; only Session.ensure's drizzle surface.
mock.module("../src/lib/db", () => ({
  appDb: {
    select: () => ({
      from: () => ({
        where: () =>
          selectError
            ? Promise.reject(selectError)
            : Promise.resolve(selectResult),
      }),
    }),
    update: () => ({
      set: (values: { locale: string }) => ({
        where: () => {
          updatedLocales.push(values.locale);
          return Promise.resolve();
        },
      }),
    }),
    insert: () => ({
      values: (v: Record<string, unknown>) => {
        inserted.push(v);
        return {
          onConflictDoNothing: () => Promise.resolve(),
          onConflictDoUpdate: () => ({
            returning: () => Promise.resolve([{ value: 1 }]),
          }),
          returning: () =>
            Promise.resolve([{ id: v.id ?? MINTED_ID, value: 1 }]),
        };
      },
    }),
  },
}));

const { appDb } = await import("../src/lib/db");
const { default: sessionMiddleware } =
  await import("../src/middleware/03-session");
const { withServerBoundary } = await import("../src/lib/failure");
const { ensureRequestSession } = await import("../src/lib/session-endpoint");

const app = new Hono<{
  Variables: SessionVariables & LanguageVariables;
}>();
app.use(sessionMiddleware());
app.get("/", (c) => c.text("ok"));
app.get("/maintenance", (c) => c.text("maintenance"));
app.get("/probe", (c) => c.json({ sid: c.get("sessionId") ?? null }));
// Echoes the request session that middleware shares with downstream handlers.
app.get("/session", (c) => c.json(getRequestSession() ?? null));
app.post("/email-addresses", (c) => c.text("ok"));
app.post("/session-mint", (c) =>
  withServerBoundary("POST nested-session", c.req.raw, async () => {
    await ensureRequestSession(c.req.raw);
    return c.text("ok");
  }),
);
app.post("/email-addresses/verify", (c) => c.text("ok"));
app.get("/healthz", () => new Response(null, { status: 200 }));
app.get("/statusz", () => new Response(null, { status: 200 }));
app.post("/api/rx-claims", () => new Response(null, { status: 200 }));
app.get("/api/email-events", (c) => c.json(getRequestSession() ?? null));
app.get("/api/runtime-config", () => new Response(null, { status: 200 }));
app.get("/api/stream", () => new Response(null, { status: 200 }));

describe("Session.decide", () => {
  test("mints when no cookie is presented", () => {
    expect(Session.decide(undefined, null, NOW)).toEqual({ kind: "mint" });
  });

  test("mints on an empty cookie value", () => {
    expect(Session.decide("", null, NOW)).toEqual({ kind: "mint" });
  });

  test("mints on a malformed id", () => {
    expect(Session.decide("not-a-uuid", null, NOW)).toEqual({ kind: "mint" });
  });

  test("mints on dashless 32-hex (not uuid-shaped)", () => {
    expect(Session.decide(VALID_ID.replaceAll("-", ""), null, NOW)).toEqual({
      kind: "mint",
    });
  });

  test("adopts a well-formed id unknown to the database", () => {
    expect(Session.decide(VALID_ID, null, NOW)).toEqual({
      kind: "adopt",
      id: VALID_ID,
    });
  });

  test("adopts uppercase hex (uuid shape is case-insensitive)", () => {
    expect(Session.decide(VALID_ID.toUpperCase(), null, NOW)).toEqual({
      kind: "adopt",
      id: VALID_ID.toUpperCase(),
    });
  });

  test("reuses a known live session", () => {
    expect(Session.decide(VALID_ID, LIVE, NOW)).toEqual({
      kind: "reuse",
      id: VALID_ID,
    });
  });

  test("mints fresh when the known session is expired", () => {
    expect(Session.decide(VALID_ID, EXPIRED, NOW)).toEqual({ kind: "mint" });
  });

  test("treats expiresAt == now as expired (boundary is exclusive)", () => {
    expect(Session.decide(VALID_ID, { expiresAt: NOW }, NOW)).toEqual({
      kind: "mint",
    });
  });
});

describe("Session.getLocale", () => {
  beforeEach(() => {
    selectResult = [];
    selectError = null;
    hitCounterIncrements = 0;
  });

  test("returns the durable session locale", async () => {
    selectResult = [{ locale: "th" }];
    expect(await Session.getLocale(appDb, VALID_ID)).toBe("th");
  });

  test("falls back to English when the session is missing", async () => {
    expect(await Session.getLocale(appDb, VALID_ID)).toBe("en");
  });
});

describe("Session.ensure", () => {
  beforeEach(() => {
    selectResult = [];
    selectError = null;
    inserted = [];
    updatedLocales = [];
  });

  test("reuse returns the durable row locale", async () => {
    selectResult = [
      { id: VALID_ID, expiresAt: new Date(Date.now() + 60_000), locale: "th" },
    ];
    expect(await Session.ensure(appDb, VALID_ID)).toEqual({
      id: VALID_ID,
      locale: "th",
    });
    expect(inserted).toHaveLength(0);
  });

  test("reuse synchronizes a changed request locale before returning", async () => {
    selectResult = [
      { id: VALID_ID, expiresAt: new Date(Date.now() + 60_000), locale: "en" },
    ];
    expect(await Session.ensure(appDb, VALID_ID, "th")).toEqual({
      id: VALID_ID,
      locale: "th",
    });
    expect(updatedLocales).toEqual(["th"]);
    expect(inserted).toHaveLength(0);
  });

  test("inserted sessions use the initial locale, else the default", async () => {
    expect(await Session.ensure(appDb, undefined, "th")).toEqual({
      id: MINTED_ID,
      locale: "th",
    });
    expect(await Session.ensure(appDb, VALID_ID)).toEqual({
      id: VALID_ID,
      locale: "en",
    });
    expect(inserted).toHaveLength(2);
  });
});

describe("session middleware", () => {
  beforeEach(() => {
    selectResult = [];
    selectError = null;
    inserted = [];
    memory.reset();
  });

  test("exempt paths do no session work", async () => {
    for (const req of [
      new Request("http://test/healthz"),
      new Request("http://test/statusz"),
      new Request("http://test/api/rx-claims", { method: "POST" }),
      new Request("http://test/api/runtime-config"),
      new Request("http://test/api/stream"),
    ]) {
      const res = await app.request(req);
      expect(res.status).toBe(200);
      expect(res.headers.get("set-cookie")).toBeNull();
    }
    expect(inserted).toHaveLength(0);
  });

  test("email events shares detected locales without adding a root span", async () => {
    const fromCookie = await app.request("/api/email-events", {
      headers: {
        cookie: `2pm_locale=th; ${Session.COOKIE}=${VALID_ID}`,
      },
    });
    expect(await fromCookie.json()).toEqual({ id: VALID_ID, locale: "th" });

    const fromHeader = await app.request("/api/email-events", {
      headers: { "accept-language": "th-TH,th;q=0.9" },
    });
    expect(await fromHeader.json()).toEqual({ locale: "th" });
    expect(inserted).toHaveLength(0);
    expect(
      memory
        .getFinishedSpans()
        .filter((span) => span.name === "GET /api/email-events"),
    ).toHaveLength(0);
  });

  test("increments the hit counter on each home page hit", async () => {
    const first = await app.request("/");
    const second = await app.request("/");
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);

    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(hitCounterIncrements).toBe(2);
  });

  test("increments the hit counter once on each maintenance page hit", async () => {
    hitCounterIncrements = 0;
    const response = await app.request("/maintenance");
    expect(response.status).toBe(200);

    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(hitCounterIncrements).toBe(1);
  });

  test("no cookie does no database work and sets no cookie", async () => {
    const res = await app.request("/probe");
    expect(await res.json()).toEqual({ sid: null });
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(inserted).toHaveLength(0);
  });

  test("shares the detected locale without creating a session", async () => {
    const res = await app.request("/session", {
      headers: { "accept-language": "th-TH,th;q=0.9" },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ locale: "th" });
    expect(inserted).toHaveLength(0);
  });

  test("a presented session round-trips without database work", async () => {
    const res = await app.request("/probe", {
      headers: { cookie: `${Session.COOKIE}=${VALID_ID}` },
    });
    expect(await res.json()).toEqual({ sid: VALID_ID });
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(inserted).toHaveLength(0);
    const root = memory
      .getFinishedSpans()
      .find((span) => span.name === "GET unmatched");
    expect(root!.attributes).toMatchObject({
      "telemetry.class": "interactive",
      "telemetry.sample.bucket": traceSampleBucket(VALID_ID),
    });
  });

  test("an unknown well-formed id is propagated without being adopted", async () => {
    const res = await app.request("/probe", {
      headers: { cookie: `${Session.COOKIE}=${VALID_ID}` },
    });
    expect(await res.json()).toEqual({ sid: VALID_ID });
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(inserted).toHaveLength(0);
  });

  test("middleware does not query or replace an expired session", async () => {
    const res = await app.request("/probe", {
      headers: { cookie: `${Session.COOKIE}=${VALID_ID}` },
    });
    expect(await res.json()).toEqual({ sid: VALID_ID });
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(inserted).toHaveLength(0);
  });

  test("shares the presented session with downstream handlers", async () => {
    const res = await app.request("/session", {
      headers: { cookie: `${Session.COOKIE}=${VALID_ID}` },
    });
    expect(await res.json()).toEqual({ id: VALID_ID, locale: "en" });
    expect(inserted).toHaveLength(0);
  });

  test("names the root span with the HTTP route and SERVER kind", async () => {
    const res = await app.request("/email-addresses", { method: "POST" });
    expect(res.status).toBe(200);
    const root = memory
      .getFinishedSpans()
      .find((span) => span.name === "POST /email-addresses");
    expect(root).toBeDefined();
    expect(root!.kind).toBe(SpanKind.SERVER);
    expect(root!.parentSpanContext).toBeUndefined();
    expect(root!.attributes).toMatchObject({
      "http.request.method": "POST",
      "http.route": "/email-addresses",
      "url.path": "/email-addresses",
      "http.response.status_code": 200,
      "telemetry.class": "interactive",
      "telemetry.sample.bucket": traceSampleBucket(root!.spanContext().traceId),
    });
  });

  test("replaces only the request root bucket after durable session creation", async () => {
    for (const scenario of ["minted", "expired"] as const) {
      memory.reset();
      selectResult =
        scenario === "expired"
          ? [{ id: VALID_ID, expiresAt: new Date(Date.now() - 1_000) }]
          : [];
      const response = await app.request("/session-mint", {
        method: "POST",
        headers:
          scenario === "expired"
            ? { cookie: `${Session.COOKIE}=${VALID_ID}` }
            : {},
      });
      expect(response.status).toBe(200);
      const spans = memory.getFinishedSpans();
      const root = spans.find((span) => span.name === "POST unmatched");
      const nested = spans.find((span) => span.name === "POST nested-session");
      expect(root?.attributes).toMatchObject({
        "telemetry.class": "interactive",
        "telemetry.sample.bucket": traceSampleBucket(MINTED_ID),
      });
      expect(nested?.parentSpanContext?.spanId).toBe(
        root?.spanContext().spanId,
      );
      expect(nested?.attributes["telemetry.class"]).toBeUndefined();
      expect(nested?.attributes["telemetry.sample.bucket"]).toBeUndefined();
      expect(
        spans.filter(
          (span) => span.attributes["telemetry.class"] !== undefined,
        ),
      ).toHaveLength(1);
    }
  });

  test("carries validated e2e baggage into the session SERVER span", async () => {
    const res = await app.request("/email-addresses", {
      method: "POST",
      headers: {
        baggage:
          "e2e.suite=2pm-web-mail-flow,e2e.run_id=01234567-89ab-cdef-0123-456789abcdef,session=test",
      },
    });
    expect(res.status).toBe(200);
    const root = memory
      .getFinishedSpans()
      .find((span) => span.name === "POST /email-addresses");
    expect(root!.attributes).toMatchObject({
      "e2e.suite": "2pm-web-mail-flow",
      "e2e.run_id": "01234567-89ab-cdef-0123-456789abcdef",
    });
  });

  test("drops baggage whose values fail validation", async () => {
    const res = await app.request("/probe", {
      headers: { baggage: "e2e.suite=UPPER,e2e.run_id=not-a-uuid" },
    });
    expect(res.status).toBe(200);
    const root = memory
      .getFinishedSpans()
      .find((span) => span.name === "GET unmatched");
    expect(root!.attributes["e2e.suite"]).toBeUndefined();
    expect(root!.attributes["e2e.run_id"]).toBeUndefined();
  });

  test("names the code verification root span with its HTTP route", async () => {
    const res = await app.request("/email-addresses/verify", {
      method: "POST",
    });
    expect(res.status).toBe(200);
    const root = memory
      .getFinishedSpans()
      .find((span) => span.name === "POST /email-addresses/verify");
    expect(root).toBeDefined();
    expect(root!.kind).toBe(SpanKind.SERVER);
    expect(root!.attributes).toMatchObject({
      "http.request.method": "POST",
      "http.route": "/email-addresses/verify",
      "url.path": "/email-addresses/verify",
      "http.response.status_code": 200,
    });
  });

  test("names unknown middleware paths unmatched with the request path", async () => {
    const res = await app.request("/probe");
    expect(res.status).toBe(200);
    const root = memory
      .getFinishedSpans()
      .find((span) => span.name === "GET unmatched");
    expect(root).toBeDefined();
    expect(root!.kind).toBe(SpanKind.SERVER);
    expect(root!.parentSpanContext).toBeUndefined();
    expect(root!.attributes).toMatchObject({
      "http.request.method": "GET",
      "http.route": "unmatched",
      "url.path": "/probe",
      "http.response.status_code": 200,
    });
  });

  test("a session database failure does not affect page middleware", async () => {
    selectError = new Error("db down");
    const res = await app.request("/probe", {
      headers: { cookie: `${Session.COOKIE}=${VALID_ID}` },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sid: VALID_ID });
    expect(inserted).toHaveLength(0);
  });

  test("a malformed cookie is ignored without database work", async () => {
    const res = await app.request("/probe", {
      headers: { cookie: `${Session.COOKIE}=garbage` },
    });
    expect(await res.json()).toEqual({ sid: null });
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(inserted).toHaveLength(0);
  });
});
