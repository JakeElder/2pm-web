import { metrics } from "@opentelemetry/api";
import {
  AggregationTemporality,
  InMemoryMetricExporter,
  MeterProvider,
  PeriodicExportingMetricReader,
} from "@opentelemetry/sdk-metrics";
import { afterAll, expect, test } from "bun:test";
import type { Pool } from "pg";

const POOL_TELEMETRY_KEY = Symbol.for("2pm.db.pool-telemetry");
const processTelemetry = globalThis as typeof globalThis & {
  [POOL_TELEMETRY_KEY]?: unknown;
};
const exporter = new InMemoryMetricExporter(AggregationTemporality.CUMULATIVE);
const reader = new PeriodicExportingMetricReader({
  exporter,
  exportIntervalMillis: 60_000,
});
const provider = new MeterProvider({ readers: [reader] });
const loadTelemetry = (copy: string) =>
  import(`../src/lib/db-telemetry.ts?${copy}`);

afterAll(async () => {
  await provider.shutdown();
  metrics.disable();
  delete processTelemetry[POOL_TELEMETRY_KEY];
});

test("exports one pool gauge set across preload and bundle module copies", async () => {
  metrics.disable();
  delete processTelemetry[POOL_TELEMETRY_KEY];
  const preload = await loadTelemetry("preload");
  const bundled = await loadTelemetry("bundle");
  expect(preload.registerPool).not.toBe(bundled.registerPool);
  const pool = {
    totalCount: 7,
    idleCount: 5,
    waitingCount: 2,
    options: { max: 20 },
  } as Pool;
  bundled.registerPool(pool, "application");
  bundled.registerPool(pool, "application");
  metrics.setGlobalMeterProvider(provider);
  preload.startPoolTelemetry();
  preload.startPoolTelemetry();
  await reader.forceFlush();

  const exported = exporter
    .getMetrics()
    .flatMap((resource) =>
      resource.scopeMetrics.flatMap((scope) => scope.metrics),
    );
  expect(exported.map((metric) => metric.descriptor.name).sort()).toEqual([
    "x_2pm.pool.idle",
    "x_2pm.pool.max",
    "x_2pm.pool.total",
    "x_2pm.pool.waiting",
  ]);
  const total = exported.find(
    (metric) => metric.descriptor.name === "x_2pm.pool.total",
  );
  expect(total?.dataPoints).toHaveLength(1);
  expect(total?.dataPoints[0]?.value).toBe(7);
  expect(total?.dataPoints[0]?.attributes).toEqual({ pool: "application" });
});
