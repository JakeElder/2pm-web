import { SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";

import { ErrorCode } from "../src/lib/errors";
import { tracer, wrapFetch } from "../src/lib/otel";
import { configWith } from "./mocks/config";
import { memory, provider } from "./tracing";

const TOKEN = "8f97254ef5:0123456789abcdef:0123456789abcdef0123456789abcd";
const SECRET = "test-cap-secret";
const VERIFY_URL =
  "http://cap-standalone.cap.svc.cluster.local:3000/8f97254ef5/siteverify";
const originalFetch = globalThis.fetch;

let enabled: boolean;
let calls: {
  url: string;
  init?: RequestInit;
  headers: Headers;
}[];
let responder: () => Response | Promise<Response>;

mock.module("../src/lib/config", () => ({
  config: configWith({
    get EMAIL_CAP_ENABLED() {
      return enabled;
    },
    CAP_SITEVERIFY_URL: VERIFY_URL,
    CAP_SECRET: SECRET,
  }),
}));

const { Cap } = await import("../src/lib/cap");

beforeEach(() => {
  enabled = true;
  calls = [];
  responder = () =>
    new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  memory.reset();
  globalThis.fetch = (async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    calls.push({
      url: String(input instanceof Request ? input.url : input),
      init,
      headers: new Headers(
        input instanceof Request ? input.headers : init?.headers,
      ),
    });
    return responder();
  }) as typeof fetch;
});

afterAll(() => {
  globalThis.fetch = originalFetch;
});

describe("Cap.verify", () => {
  test("posts only the token and secret to siteverify", async () => {
    expect(await Cap.verify(TOKEN)).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(VERIFY_URL);
    expect(calls[0].init?.method).toBe("POST");
    expect(calls[0].init?.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({
      secret: SECRET,
      response: TOKEN,
    });
  });

  test("returns false for expected token rejection responses", async () => {
    for (const status of [400, 403, 404]) {
      responder = () =>
        new Response(
          JSON.stringify({ success: false, error: "Token not found" }),
          {
            status,
            headers: { "content-type": "application/json" },
          },
        );
      expect(await Cap.verify(TOKEN)).toBe(false);
    }
    expect(calls).toHaveLength(3);
  });

  test("skips all provider work when explicitly disabled", async () => {
    enabled = false;
    expect(await Cap.verify(undefined)).toBe(true);
    expect(calls).toHaveLength(0);
  });

  test("translates network failures without retaining request material", async () => {
    responder = () => Promise.reject(new Error("connection failed"));
    const err = await Cap.verify(TOKEN).catch((error: unknown) => error);
    expect(err).toMatchObject({
      name: "AppError",
      code: ErrorCode.CAP_VERIFY_FAILED,
      context: { url: VERIFY_URL, cause: "Error" },
    });
    expect(JSON.stringify(err)).not.toContain(TOKEN);
    expect(JSON.stringify(err)).not.toContain(SECRET);
  });

  test("translates timeouts", async () => {
    responder = () =>
      Promise.reject(new DOMException("timed out", "TimeoutError"));
    await expect(Cap.verify(TOKEN)).rejects.toMatchObject({
      code: ErrorCode.CAP_VERIFY_FAILED,
      context: { url: VERIFY_URL, cause: "TimeoutError" },
    });
  });

  test("fails closed on provider 5xx", async () => {
    responder = () => new Response(null, { status: 502 });
    await expect(Cap.verify(TOKEN)).rejects.toMatchObject({
      code: ErrorCode.CAP_VERIFY_FAILED,
      context: { url: VERIFY_URL, status: 502 },
    });
    await provider.forceFlush();
    const span = memory
      .getFinishedSpans()
      .find((candidate) => candidate.name === "cap.verify");
    expect(span?.status.code).toBe(SpanStatusCode.ERROR);
  });

  test("fails closed on non-JSON and invalid success responses", async () => {
    responder = () => new Response("not json", { status: 200 });
    await expect(Cap.verify(TOKEN)).rejects.toMatchObject({
      code: ErrorCode.CAP_VERIFY_FAILED,
      context: { url: VERIFY_URL, status: 200, cause: "invalid_response" },
    });
    responder = () =>
      new Response(JSON.stringify({ success: false }), { status: 200 });
    await expect(Cap.verify(TOKEN)).rejects.toMatchObject({
      code: ErrorCode.CAP_VERIFY_FAILED,
      context: { url: VERIFY_URL, status: 200, cause: "invalid_response" },
    });
  });

  test("does not mark expected token rejection as a span error", async () => {
    responder = () =>
      new Response(
        JSON.stringify({ success: false, error: "Token not found" }),
        {
          status: 404,
          headers: { "content-type": "application/json" },
        },
      );
    wrapFetch();
    await tracer.startActiveSpan(
      "email-addresses.request-code",
      async (operation) => {
        expect(await Cap.verify(TOKEN)).toBe(false);
        operation.end();
      },
    );
    await provider.forceFlush();
    const spans = memory.getFinishedSpans();
    const operation = spans.find(
      (span) => span.name === "email-addresses.request-code",
    );
    const cap = spans.find((span) => span.name === "cap.verify");
    const client = spans.find((span) => span.name === "http.post");
    expect(operation!.status.code).not.toBe(SpanStatusCode.ERROR);
    expect(cap!.status.code).not.toBe(SpanStatusCode.ERROR);
    expect(cap!.attributes).toMatchObject({ "cap.result": "rejected" });
    expect(client!.status.code).not.toBe(SpanStatusCode.ERROR);
    expect(operation!.events).toHaveLength(0);
    expect(client!.events).toHaveLength(0);
  });

  test("creates a siteverify child span without token or secret attributes", async () => {
    wrapFetch();
    await tracer.startActiveSpan(
      "email-addresses.request-code",
      async (operation) => {
        expect(await Cap.verify(TOKEN)).toBe(true);
        operation.end();
      },
    );
    await provider.forceFlush();
    const spans = memory.getFinishedSpans();
    const operation = spans.find(
      (span) => span.name === "email-addresses.request-code",
    );
    const cap = spans.find((span) => span.name === "cap.verify");
    const client = spans.find((span) => span.name === "http.post");
    expect(operation).toBeDefined();
    expect(cap).toBeDefined();
    expect(client).toBeDefined();
    expect(cap!.parentSpanContext?.spanId).toBe(
      operation!.spanContext().spanId,
    );
    expect(client!.parentSpanContext?.spanId).toBe(cap!.spanContext().spanId);
    expect(cap!.kind).toBe(SpanKind.INTERNAL);
    expect(cap!.attributes).toMatchObject({
      "abuse.protection.operation": "email-addresses.request-code",
      "abuse.protection.provider": "cap",
      "cap.result": "allowed",
    });
    expect(client!.attributes).toMatchObject({
      "http.request.method": "POST",
      "server.address": "cap-standalone.cap.svc.cluster.local:3000",
      "url.path": "/8f97254ef5/siteverify",
      "http.response.status_code": 200,
    });
    expect(client!.status.code).not.toBe(SpanStatusCode.ERROR);
    expect(JSON.stringify(client!.attributes)).not.toContain(TOKEN);
    expect(JSON.stringify(client!.attributes)).not.toContain(SECRET);
  });
});
