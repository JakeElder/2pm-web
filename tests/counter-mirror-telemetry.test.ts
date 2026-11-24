import { metrics } from "@opentelemetry/api";
import {
  AggregationTemporality,
  InMemoryMetricExporter,
  MeterProvider,
  PeriodicExportingMetricReader,
} from "@opentelemetry/sdk-metrics";
import { afterEach, expect, mock, test } from "bun:test";

import type { Db } from "../src/lib/db";

mock.module("../src/lib/db", () => ({ appDb: null }));
mock.module("../src/lib/counter", () => ({
  Counter: { get: async () => 41 },
}));
mock.module("../src/lib/hearts", () => ({
  HEARTS_STATE_ID: "heart_count",
  Hearts: { snapshot: async () => ({ total: 7, hearted: false }) },
}));
mock.module("../src/lib/log", () => ({
  Logger: { event: () => undefined },
}));

const { startCounterMirror } = await import("../src/lib/counter-mirror");

const exporter = new InMemoryMetricExporter(AggregationTemporality.CUMULATIVE);
const reader = new PeriodicExportingMetricReader({
  exporter,
  exportIntervalMillis: 60_000,
});
const provider = new MeterProvider({ readers: [reader] });

afterEach(async () => {
  await provider.shutdown();
  metrics.disable();
});

test("registers gauges with the active SDK and observes the mirrored totals", async () => {
  metrics.setGlobalMeterProvider(provider);
  let markSynced = () => {};
  const synced = new Promise<void>((resolve) => {
    markSynced = resolve;
  });
  const db = {
    insert: () => ({
      values: () => ({
        onConflictDoUpdate: async () => {
          markSynced();
        },
      }),
    }),
  } as unknown as Db;

  startCounterMirror(db);
  await synced;
  await reader.forceFlush();

  const names = exporter
    .getMetrics()
    .flatMap((resource) =>
      resource.scopeMetrics.flatMap((scope) =>
        scope.metrics.map((metric) => metric.descriptor.name),
      ),
    );
  expect(names).toContain("x_2pm.heart_count");
  expect(names).toContain("x_2pm.hit_count");
});
