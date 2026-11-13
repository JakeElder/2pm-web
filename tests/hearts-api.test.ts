import { SpanKind } from "@opentelemetry/api";
import { beforeEach, describe, expect, mock, test } from "bun:test";

import { databaseError } from "../src/lib/errors";
import { t } from "../src/lib/i18n/t";
import { runWithSession } from "../src/lib/session-request";
import { configWith } from "./mocks/config";
import { expectLog, makeLogger } from "./mocks/log";
import { memory, provider } from "./tracing";

const { Logger, logs } = makeLogger();

let setCalls: { sessionId: string; give: boolean }[];
let setResult: { total: number; hearted: boolean };
let setError: unknown;
let protectionCalls: number;
let protectionImpl: () => Promise<Response | null>;
let ensureCalls: number;

mock.module("../src/lib/config", () => ({ config: configWith() }));
mock.module("../src/lib/db", () => ({ appDb: null }));
mock.module("../src/lib/log", () => ({ Logger }));
mock.module("../src/lib/session", () => ({
  Session: class {
    static readonly COOKIE = "2pm_session_id";
    static readonly TTL_MS = 30 * 24 * 60 * 60 * 1000;
    static async ensure(
      _db: unknown,
      presented?: string,
      locale?: "en",
    ): Promise<{ id: string; locale: "en" }> {
      ensureCalls += 1;
      if (presented) {
        return { id: presented, locale: locale ?? "en" };
      }
      return { id: "minted-session", locale: locale ?? "en" };
    }
  },
}));
mock.module("../src/lib/hearts", () => ({
  Hearts: class {
    static async set(
      _db: unknown,
      sessionId: string,
      give: boolean,
    ): Promise<{ total: number; hearted: boolean }> {
      setCalls.push({ sessionId, give });
      if (setError) {
        throw setError;
      }
      return setResult;
    }
  },
}));
mock.module("../src/lib/rate-limit-protection", () => ({
  RateLimitProtection: class {
    static async check(): Promise<Response | null> {
      protectionCalls += 1;
      return protectionImpl();
    }
  },
}));

const { POST } = await import("../src/pages/_api/api/hearts");

const post = (headers: Record<string, string> = {}, body?: unknown) =>
  POST(
    new Request("http://test/api/hearts", {
      method: "POST",
      headers,
      body: JSON.stringify(body ?? { give: true }),
    }),
  );

beforeEach(() => {
  setCalls = [];
  setResult = { total: 42, hearted: true };
  setError = undefined;
  protectionCalls = 0;
  protectionImpl = () => Promise.resolve(null);
  ensureCalls = 0;
  logs.length = 0;
  memory.reset();
});

describe("POST /api/hearts", () => {
  test("sets a heart for the presented session", async () => {
    const res = await runWithSession({ id: "als-session", locale: "en" }, () =>
      post({
        "sec-fetch-site": "same-origin",
        cookie: "2pm_session_id=als-session",
      }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ total: 42, hearted: true });
    expect(setCalls).toEqual([{ sessionId: "als-session", give: true }]);
    expect(ensureCalls).toBe(1);
    expect(res.headers.get("set-cookie")).toBe(null);
  });

  test("takes a heart back for the presented session", async () => {
    setResult = { total: 41, hearted: false };
    const res = await runWithSession({ id: "als-session", locale: "en" }, () =>
      post(
        {
          "sec-fetch-site": "same-origin",
          cookie: "2pm_session_id=als-session",
        },
        { give: false },
      ),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ total: 41, hearted: false });
    expect(setCalls).toEqual([{ sessionId: "als-session", give: false }]);
  });

  test("mints a durable session and cookie when none was presented", async () => {
    const res = await post({ "sec-fetch-site": "same-origin" });
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie");
    expect(cookie).toContain("2pm_session_id=minted-session");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("Path=/");
    expect(cookie).toContain("Max-Age=2592000");
    expect(setCalls).toEqual([{ sessionId: "minted-session", give: true }]);
  });

  test("rejects cross-site posts before any work", async () => {
    const res = await post({ "sec-fetch-site": "cross-site" });
    expect(res.status).toBe(403);
    expect(setCalls).toEqual([]);
    expect(ensureCalls).toBe(0);
    expect(protectionCalls).toBe(0);
  });

  test("rejects a mismatched origin header", async () => {
    const res = await post({ origin: "http://evil.example" });
    expect(res.status).toBe(403);
    expect(setCalls).toEqual([]);
  });

  test("rejects an invalid body before protection or session work", async () => {
    const badBody = post({ "sec-fetch-site": "same-origin" }, { give: "yes" });
    const badJson = POST(
      new Request("http://test/api/hearts", {
        method: "POST",
        headers: { "sec-fetch-site": "same-origin" },
        body: "not json",
      }),
    );
    for (const res of (await Promise.all([badBody, badJson])) as Response[]) {
      expect(res.status).toBe(400);
    }
    expect(setCalls).toEqual([]);
    expect(protectionCalls).toBe(0);
    expect(ensureCalls).toBe(0);
  });

  test("passes a rate-limit denial through before session work", async () => {
    protectionImpl = () =>
      Promise.resolve(new Response("too many requests", { status: 429 }));
    const res = await post({ "sec-fetch-site": "same-origin" });
    expect(res.status).toBe(429);
    expect(setCalls).toEqual([]);
    expect(ensureCalls).toBe(0);
    expect(protectionCalls).toBe(1);
  });

  test("maps store failures to the registered 500", async () => {
    setError = databaseError("hearts.set", new Error("pg down"));
    const res = await runWithSession({ id: "als-session", locale: "en" }, () =>
      post({
        "sec-fetch-site": "same-origin",
        cookie: "2pm_session_id=als-session",
      }),
    );
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(t("failure.response.internal-error"));
    expect(logs).toEqual([
      expectLog("server.request.failed", {
        err: expect.any(String),
        code: "DB_OPERATION_FAILED",
        operation: "hearts.set",
        cause: "Error",
      }),
    ]);
  });

  test("spans the click boundary with the route and outcome attributes", async () => {
    const res = await runWithSession({ id: "als-session", locale: "en" }, () =>
      post(
        {
          "sec-fetch-site": "same-origin",
          cookie: "2pm_session_id=als-session",
        },
        { give: true },
      ),
    );
    expect(res.status).toBe(200);
    await provider.forceFlush();
    const span = memory
      .getFinishedSpans()
      .find((s) => s.name === "hearts.click");
    expect(span).toBeDefined();
    expect(span!.kind).toBe(SpanKind.SERVER);
    expect(span!.attributes).toMatchObject({
      "http.route": "/api/hearts",
      "http.request.method": "POST",
      "hearts.total": 42,
      "hearts.hearted": true,
    });
  });
});
