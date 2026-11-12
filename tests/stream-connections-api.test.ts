import { createKvClient, createMemoryAdapter } from "@infra/kv";
import { SpanKind } from "@opentelemetry/api";
import { Type } from "@sinclair/typebox";
import { afterAll, describe, expect, mock, test } from "bun:test";

import { makeLogger } from "./mocks/log";
import { memory } from "./tracing";

const kvKeys = { connections: { schema: Type.Integer() } };
const adapter = createMemoryAdapter();
const client = createKvClient({ adapter, keys: kvKeys });
await client.start();

const { Logger } = makeLogger();

mock.module("../src/lib/log", () => ({ Logger }));
mock.module("../src/lib/kv", () => ({
  kv: client,
  kvKeys,
  kvEnabled: () => true,
  kvReady: () => true,
  kvSnapshot: () => client.get("connections"),
}));

const { GET } = await import("../src/pages/_api/api/stream-connections");

afterAll(async () => {
  await client.close();
});

describe("GET /api/stream-connections", () => {
  test("streams the initial value and subsequent changes", async () => {
    adapter.set("connections", "2");
    const abort = new AbortController();
    const response = await GET(
      new Request("http://test/api/stream-connections", {
        signal: abort.signal,
      }),
    );
    expect(response.headers.get("content-type")).toBe("text/event-stream");
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();

    const initial = await reader.read();
    expect(decoder.decode(initial.value)).toBe('data: {"value":2}\n\n');

    adapter.set("connections", "3");
    const increased = await reader.read();
    expect(decoder.decode(increased.value)).toBe('data: {"value":3}\n\n');

    adapter.set("connections", "1");
    const decreased = await reader.read();
    expect(decoder.decode(decreased.value)).toBe('data: {"value":1}\n\n');

    await reader.cancel();
    abort.abort();
    const closed = await reader.read();
    expect(closed.done).toBe(true);

    const span = memory
      .getFinishedSpans()
      .find((candidate) => candidate.name === "GET /api/stream-connections");
    expect(span).toBeDefined();
    expect(span?.kind).toBe(SpanKind.SERVER);
    expect(span?.attributes).toMatchObject({
      "http.request.method": "GET",
      "http.route": "/api/stream-connections",
      "http.response.status_code": 200,
    });
  });

  test("suppresses frames while the value is invalid or absent", async () => {
    adapter.set("connections", '"not-an-integer"');
    const abort = new AbortController();
    const response = await GET(
      new Request("http://test/api/stream-connections", {
        signal: abort.signal,
      }),
    );
    const reader = response.body!.getReader();

    // The invalid value never replaced the last known good one.
    const retained = await reader.read();
    expect(new TextDecoder().decode(retained.value)).toBe(
      'data: {"value":1}\n\n',
    );

    adapter.set("connections", "4");
    const defined = await reader.read();
    expect(new TextDecoder().decode(defined.value)).toBe(
      'data: {"value":4}\n\n',
    );

    await reader.cancel();
    abort.abort();
  });
});
