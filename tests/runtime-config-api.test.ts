import {
  createMemoryAdapter,
  createRuntimeConfig,
} from "@infra/kv/runtime-config";
import { SpanKind } from "@opentelemetry/api";
import { afterAll, describe, expect, mock, test } from "bun:test";

import { runtimeConfigKeys } from "../src/lib/runtime-config-keys";
import { configWith } from "./mocks/config";
import { makeLogger } from "./mocks/log";
import { memory } from "./tracing";

const adapter = createMemoryAdapter();
const client = createRuntimeConfig({ adapter, keys: runtimeConfigKeys });
await client.start();

const { Logger } = makeLogger();

mock.module("../src/lib/config", () => ({ config: configWith() }));
mock.module("../src/lib/log", () => ({ Logger }));
mock.module("../src/lib/runtime-config", () => ({ runtimeConfig: client }));

const { GET } = await import("../src/pages/_api/api/runtime-config");

afterAll(async () => {
  await client.close();
});

describe("GET /api/runtime-config", () => {
  test("streams the initial public value and subsequent changes", async () => {
    const abort = new AbortController();
    const response = await GET(
      new Request("http://test/api/runtime-config", { signal: abort.signal }),
    );
    expect(response.headers.get("content-type")).toBe("text/event-stream");
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();

    const initial = await reader.read();
    expect(initial.done).toBe(false);
    expect(decoder.decode(initial.value)).toBe(
      `data: ${JSON.stringify(client.get())}\n\n`,
    );

    adapter.set("maintenance-mode", "true");
    const changed = await reader.read();
    expect(changed.done).toBe(false);
    expect(decoder.decode(changed.value)).toBe(
      `data: ${JSON.stringify(client.get())}\n\n`,
    );
    expect(client.get("maintenance-mode")).toBe(true);

    await reader.cancel();
    abort.abort();
    const closed = await reader.read();
    expect(closed.done).toBe(true);

    const span = memory
      .getFinishedSpans()
      .find((candidate) => candidate.name === "GET /api/runtime-config");
    expect(span).toBeDefined();
    expect(span?.kind).toBe(SpanKind.SERVER);
    expect(span?.attributes).toMatchObject({
      "http.request.method": "GET",
      "http.route": "/api/runtime-config",
      "http.response.status_code": 200,
    });
  });
});
