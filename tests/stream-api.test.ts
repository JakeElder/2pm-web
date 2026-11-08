import { metrics } from "@opentelemetry/api";
import {
  AggregationTemporality,
  InMemoryMetricExporter,
  MeterProvider,
  PeriodicExportingMetricReader,
} from "@opentelemetry/sdk-metrics";
import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";

import { configWith } from "./mocks/config";

// The route module binds its meter at import: the test provider must be
// global before the dynamic import below. The exporter satisfies the
// reader constructor only; assertions read collect() results directly.
const exporter = new InMemoryMetricExporter(AggregationTemporality.CUMULATIVE);
const reader = new PeriodicExportingMetricReader({
  exporter,
  exportIntervalMillis: 3_600_000,
});
metrics.setGlobalMeterProvider(new MeterProvider({ readers: [reader] }));

mock.module("../src/lib/config", () => ({ config: configWith() }));

const { GET } = await import("../src/pages/_api/api/stream");

type UpstreamHandler = () => Response | Promise<Response>;

let upstream: UpstreamHandler;

const originalFetch = globalThis.fetch;
globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
  const signal = init?.signal;
  if (signal?.aborted) {
    throw signal.reason;
  }
  return upstream();
}) as typeof fetch;

afterAll(() => {
  globalThis.fetch = originalFetch;
});

const request = (signal?: AbortSignal) =>
  new Request("http://test/api/stream", { signal });

const chunk = (size: number) => new Uint8Array(size);

const chunkedUpstream =
  (
    chunks: Uint8Array[],
    headers: Record<string, string> = { "content-type": "audio/mpeg" },
  ): UpstreamHandler =>
  () => {
    let next = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (next < chunks.length) {
          controller.enqueue(chunks[next++]);
        } else {
          controller.close();
        }
      },
    });
    return new Response(body, { status: 200, headers });
  };

const endlessUpstream =
  (onCancel: () => void): UpstreamHandler =>
  () => {
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(chunk(16));
      },
      cancel() {
        onCancel();
      },
    });
    return new Response(body, { headers: { "content-type": "audio/mpeg" } });
  };

const readAll = async (res: Response): Promise<number> => {
  const body = res.body!.getReader();
  let total = 0;
  for (;;) {
    const { done, value } = await body.read();
    if (done) {
      return total;
    }
    total += value.byteLength;
  }
};

// Cumulative SDK state persists across tests in the file, so assertions
// read per-test deltas against a beforeEach baseline.
const keyOf = (name: string, attrs: Record<string, string>) =>
  `${name}|${Object.entries(attrs)
    .map(([k, v]) => `${k}=${v}`)
    .join("&")}`;

const totals = async (): Promise<Map<string, number>> => {
  const { resourceMetrics, errors } = await reader.collect();
  expect(errors).toEqual([]);
  const map = new Map<string, number>();
  for (const scopeMetrics of resourceMetrics.scopeMetrics) {
    for (const metric of scopeMetrics.metrics) {
      for (const point of metric.dataPoints) {
        const key = keyOf(
          metric.descriptor.name,
          point.attributes as Record<string, string>,
        );
        // sum/gauge points carry a number; histogram points never occur here
        map.set(key, (map.get(key) ?? 0) + (point.value as number));
      }
    }
  }
  return map;
};

let baseline = new Map<string, number>();

const deltaOf = async (
  name: string,
  attrs: Record<string, string> = {},
): Promise<number> => {
  const now = await totals();
  return (
    (now.get(keyOf(name, attrs)) ?? 0) - (baseline.get(keyOf(name, attrs)) ?? 0)
  );
};

// Absolute reads expose cross-test leaks that deltas would hide.
const absoluteOf = async (name: string): Promise<number> =>
  (await totals()).get(keyOf(name, {})) ?? 0;

beforeEach(async () => {
  upstream = chunkedUpstream([chunk(8)]);
  baseline = await totals();
});

describe("GET /api/stream metrics", () => {
  test("counts a completed stream: bytes, ttfb, duration, and active back to zero", async () => {
    upstream = chunkedUpstream([chunk(1), chunk(2), chunk(4)]);

    const res = await GET(request());
    expect(res.status).toBe(200);
    expect(await readAll(res)).toBe(7);

    expect(await deltaOf("x_2pm.stream.starts")).toBe(1);
    expect(await deltaOf("x_2pm.stream.active")).toBe(0);
    expect(
      await deltaOf("x_2pm.stream.outcomes", { outcome: "complete" }),
    ).toBe(1);
    expect(await deltaOf("x_2pm.stream.bytes")).toBe(7);
    // three chunks, but TTFB observes only the first body chunk
    expect(await deltaOf("x_2pm.stream.ttfb.count")).toBe(1);
    expect(await deltaOf("x_2pm.stream.ttfb.sum")).toBeGreaterThanOrEqual(0);
    expect(await deltaOf("x_2pm.stream.duration.count")).toBe(1);
    expect(await deltaOf("x_2pm.stream.duration.sum")).toBeGreaterThan(0);
  });

  test("passes through the upstream content type and defaults it", async () => {
    upstream = chunkedUpstream([chunk(8)], { "content-type": "audio/aac" });
    const aac = await GET(request());
    expect(aac.headers.get("content-type")).toBe("audio/aac");
    await readAll(aac);

    upstream = () =>
      new Response(new ReadableStream<Uint8Array>({ pull() {} }), {
        status: 200,
      });
    const res = await GET(request());
    expect(res.headers.get("content-type")).toBe("audio/mpeg");
    expect(res.headers.get("cache-control")).toBe("no-store");
    // the never-ending body keeps the stream active until it is released
    await res.body!.cancel();
  });

  test("client cancellation ends as a disconnect and cancels upstream", async () => {
    let canceled = false;
    upstream = endlessUpstream(() => {
      canceled = true;
    });

    const res = await GET(request());
    const body = res.body!.getReader();
    expect((await body.read()).value!.byteLength).toBe(16);
    await body.cancel();

    expect(canceled).toBe(true);
    expect(await deltaOf("x_2pm.stream.active")).toBe(0);
    expect(
      await deltaOf("x_2pm.stream.outcomes", { outcome: "client-disconnect" }),
    ).toBe(1);
    expect(await deltaOf("x_2pm.stream.bytes")).toBe(16);
  });

  test("request abort before the body ends as a disconnect, not an upstream error", async () => {
    const controller = new AbortController();
    const hanging = new Promise<Response>((_, reject) => {
      controller.signal.addEventListener(
        "abort",
        () => reject(controller.signal.reason),
        { once: true },
      );
    });
    upstream = () => hanging;

    const pending = GET(request(controller.signal));
    controller.abort();
    expect((await pending).status).toBe(502);

    expect(
      await deltaOf("x_2pm.stream.outcomes", { outcome: "client-disconnect" }),
    ).toBe(1);
    expect(
      await deltaOf("x_2pm.stream.outcomes", { outcome: "upstream-error" }),
    ).toBe(0);
    expect(await deltaOf("x_2pm.stream.active")).toBe(0);
  });

  test("upstream non-200 returns 502 and records an upstream error", async () => {
    upstream = () => new Response(null, { status: 503 });

    const res = await GET(request());
    expect(res.status).toBe(502);

    expect(
      await deltaOf("x_2pm.stream.outcomes", { outcome: "upstream-error" }),
    ).toBe(1);
    expect(await deltaOf("x_2pm.stream.ttfb.count")).toBe(0);
    expect(await deltaOf("x_2pm.stream.active")).toBe(0);
  });

  test("upstream connect failure returns 502 and records an upstream error", async () => {
    upstream = () => {
      throw new Error("relay down");
    };

    const res = await GET(request());
    expect(res.status).toBe(502);
    expect(
      await deltaOf("x_2pm.stream.outcomes", { outcome: "upstream-error" }),
    ).toBe(1);
    expect(await deltaOf("x_2pm.stream.active")).toBe(0);
  });

  test("upstream mid-stream error ends as an upstream error with bytes kept", async () => {
    let pulls = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls += 1;
        if (pulls === 1) {
          controller.enqueue(chunk(8));
        } else {
          controller.error(new Error("relay reset"));
        }
      },
    });
    upstream = () => new Response(body, { status: 200 });

    const res = await GET(request());
    await expect(readAll(res)).rejects.toThrow("relay reset");

    expect(
      await deltaOf("x_2pm.stream.outcomes", { outcome: "upstream-error" }),
    ).toBe(1);
    expect(await deltaOf("x_2pm.stream.bytes")).toBe(8);
    expect(await deltaOf("x_2pm.stream.active")).toBe(0);
  });

  test("active tracks concurrent streams and returns to zero across many requests", async () => {
    upstream = endlessUpstream(() => {});
    const first = await GET(request());
    const firstBody = first.body!.getReader();
    await firstBody.read();
    const second = await GET(request());
    const secondBody = second.body!.getReader();
    await secondBody.read();
    expect(await deltaOf("x_2pm.stream.active")).toBe(2);
    await firstBody.cancel();
    await secondBody.cancel();

    for (let i = 0; i < 4; i += 1) {
      upstream = chunkedUpstream([chunk(4)]);
      await readAll(await GET(request()));
      upstream = () => new Response(null, { status: 500 });
      await GET(request());
    }

    expect(await deltaOf("x_2pm.stream.active")).toBe(0);
    expect(await absoluteOf("x_2pm.stream.active")).toBe(0);
    expect(await deltaOf("x_2pm.stream.starts")).toBe(10);
    expect(await deltaOf("x_2pm.stream.duration.count")).toBe(10);
  });
});
