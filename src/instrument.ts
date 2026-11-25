import { diag, DiagConsoleLogger, DiagLogLevel } from "@opentelemetry/api";
import { BaggageLogRecordProcessor } from "@opentelemetry/baggage-log-record-processor";
import { BaggageSpanProcessor } from "@opentelemetry/baggage-span-processor";
import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import { OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-http";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { PgInstrumentation } from "@opentelemetry/instrumentation-pg";
import { PinoInstrumentation } from "@opentelemetry/instrumentation-pino";
import {
  envDetector,
  hostDetector,
  processDetector,
  resourceFromAttributes,
} from "@opentelemetry/resources";
import { BatchLogRecordProcessor } from "@opentelemetry/sdk-logs";
import { PeriodicExportingMetricReader } from "@opentelemetry/sdk-metrics";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { BatchSpanProcessor } from "@opentelemetry/sdk-trace";

import { baggageEgressAllowed } from "./lib/baggage-egress";
import { config } from "./lib/config";
import { startCounterMirror } from "./lib/counter-mirror";
import { annotatePoolConnection, startPoolTelemetry } from "./lib/db-telemetry";
import { isE2EBaggageKey } from "./lib/e2e-baggage";
import { buildEnvReport } from "./lib/env";
import { startEventLoopMetrics } from "./lib/event-loop-metrics";
import { Logger } from "./lib/log";
import { wrapFetch } from "./lib/otel";
import { runtimeConfig } from "./lib/runtime-config";
import { watchRuntimeConfigChanges } from "./lib/runtime-config-changes";

// Preloaded before Waku so the SDK registers before Vite loads app modules.
// Native fetch and Bun.serve cannot be auto-instrumented; wrapFetch supplies
// client spans, and the provider, context manager, and propagator enable W3C propagation.
let sdk: NodeSDK | undefined;
if (config.OTEL_ENABLED) {
  // Export failures are silent without a diagnostic logger.
  diag.setLogger(new DiagConsoleLogger(), DiagLogLevel.ERROR);
  wrapFetch({ allowsBaggageEgress: baggageEgressAllowed });
  sdk = new NodeSDK({
    resource: resourceFromAttributes({
      "service.name": config.OTEL_SERVICE_NAME,
      "deployment.environment.name": process.env.NODE_ENV ?? "development",
      // ADR 0012 routes app logs by this attribute; unstamped signals use the catch-all.
      "oo.stream": "apps",
    }),
    // Env runs last so OTEL_RESOURCE_ATTRIBUTES can override detected host.name.
    resourceDetectors: [hostDetector, processDetector, envDetector],
    // Explicit readers/processors disable SDK exporter auto-configuration.
    metricReaders: [
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter({
          url: `${config.OTEL_EXPORTER_OTLP_ENDPOINT}/v1/metrics`,
        }),
        // Keep active-stream gauges live; the small metric family keeps volume low.
        exportIntervalMillis: 15_000,
      }),
    ],
    spanProcessors: [
      new BaggageSpanProcessor(isE2EBaggageKey),
      new BatchSpanProcessor({
        exporter: new OTLPTraceExporter({
          url: `${config.OTEL_EXPORTER_OTLP_ENDPOINT}/v1/traces`,
        }),
      }),
    ],
    logRecordProcessors: [
      new BaggageLogRecordProcessor(isE2EBaggageKey),
      new BatchLogRecordProcessor({
        exporter: new OTLPLogExporter({
          url: `${config.OTEL_EXPORTER_OTLP_ENDPOINT}/v1/logs`,
        }),
      }),
    ],
    // Parented pg queries trace without background noise. Pino records gain trace
    // context and ship through the logs SDK; its CJS patch needs lib/log's require seam.
    instrumentations: [
      new PgInstrumentation({
        requireParentSpan: true,
        enhancedDatabaseReporting: config.OTEL_PG_ENHANCED_REPORTING,
        ignoreConnectSpans: config.OTEL_PG_IGNORE_CONNECT_SPANS,
        addSqlCommenterCommentToQueries: config.OTEL_PG_SQL_COMMENTER,
        connectionHook: annotatePoolConnection,
      }),
      new PinoInstrumentation(),
    ],
  });
  sdk.start();
  startPoolTelemetry();
  startEventLoopMetrics();
  Logger.info(
    { endpoint: config.OTEL_EXPORTER_OTLP_ENDPOINT },
    "otel traces and metrics enabled",
  );
}

let fatalStarted = false;
const fatal = (
  event: "process.exception.fatal" | "process.promise.rejected",
  err: unknown,
): void => {
  if (fatalStarted) {
    return;
  }
  fatalStarted = true;
  process.exitCode = 1;
  const timeout = setTimeout(() => process.exit(1), 3_000);
  const done = () => {
    clearTimeout(timeout);
    process.exit(1);
  };
  try {
    Logger.event(event, { err: String(err) });
  } catch {
    // The fatal path must still exit when logging itself is broken.
  }
  if (sdk) {
    void sdk.shutdown().then(done, done);
  } else {
    setTimeout(done, 25);
  }
};
process.on("uncaughtException", (err) => fatal("process.exception.fatal", err));
process.on("unhandledRejection", (err) =>
  fatal("process.promise.rejected", err),
);
process.once("SIGTERM", () => {
  const timeout = setTimeout(() => process.exit(1), 3_000);
  void runtimeConfig.close().finally(() => {
    clearTimeout(timeout);
    process.exit(0);
  });
});

await runtimeConfig.start();
Logger.event("runtime.config.initialized", {
  values: runtimeConfig.get(),
});
watchRuntimeConfigChanges(runtimeConfig, ({ diff }) => {
  Logger.event("runtime.config.changed", { diff });
});
startCounterMirror();

// Invalid env exits in lib/config before this masked boot summary can run.
const report = buildEnvReport();
Logger.info(
  {
    port: config.PORT,
    capEnabled: config.CAP_SECRET.length > 0,
    env: Object.fromEntries(
      report.rows.map((r) => [r.key, { value: r.display, source: r.source }]),
    ),
  },
  "starting",
);
