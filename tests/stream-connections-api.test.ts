import { SpanKind } from "@opentelemetry/api";
import { beforeEach, describe, expect, mock, test } from "bun:test";

import { configWith } from "./mocks/config";
import { makeLogger } from "./mocks/log";
import { memory } from "./tracing";

let nodes: Array<{ audience: number }> = [];
let ready = Promise.resolve();
const listeners = new Set<() => void>();

const { Logger } = makeLogger();
mock.module("../src/lib/config", () => ({ config: configWith() }));
mock.module("../src/lib/log", () => ({ Logger }));
mock.module("../src/lib/stream-fleet", () => ({
  liveStreamNodes: () => nodes,
  onStreamFleetChange: (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  streamFleetReady: () => ready,
}));

const { GET } = await import("../src/pages/_api/api/stream-connections");

beforeEach(() => {
  nodes = [];
  ready = Promise.resolve();
  listeners.clear();
});

describe("GET /api/stream-connections", () => {
  test("streams the audience sum and subsequent changes", async () => {
    nodes = [{ audience: 2 }, { audience: 3 }];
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
    expect(decoder.decode(initial.value)).toBe('data: {"value":5}\n\n');

    nodes = [{ audience: 4 }, { audience: 3 }];
    for (const listener of listeners) {
      listener();
    }
    const increased = await reader.read();
    expect(decoder.decode(increased.value)).toBe('data: {"value":7}\n\n');

    nodes = [{ audience: 1 }];
    for (const listener of listeners) {
      listener();
    }
    const decreased = await reader.read();
    expect(decoder.decode(decreased.value)).toBe('data: {"value":1}\n\n');

    await reader.cancel();
    abort.abort();
    expect(listeners.size).toBe(0);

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

  test("an abort during cold start never registers a fleet listener", async () => {
    let resolveReady!: () => void;
    ready = new Promise<void>((resolve) => {
      resolveReady = resolve;
    });
    const abort = new AbortController();
    const response = await GET(
      new Request("http://test/api/stream-connections", {
        signal: abort.signal,
      }),
    );
    const reader = response.body!.getReader();

    abort.abort();
    resolveReady();
    const closed = await reader.read();
    expect(closed.done).toBe(true);
    expect(listeners.size).toBe(0);
  });
});
