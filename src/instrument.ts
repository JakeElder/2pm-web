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
import { annotatePoolConnection } from "./lib/db-telemetry";
import { isE2EBaggageKey } from "./lib/e2e-baggage";
import { buildEnvReport } from "./lib/env";
import { startEventLoopMetrics } from "./lib/event-loop-metrics";
import { kv, kvEnabled, kvStart } from "./lib/kv";
import { Logger } from "./lib/log";
import { wrapFetch } from "./lib/otel";
import { runtimeConfig } from "./lib/runtime-config";
import { watchRuntimeConfigChanges } from "./lib/runtime-config-changes";

// Preloaded ahead of waku (bun --preload in dev/start): the SDK registers
// before vite loads any app module. fetch and Bun.serve are bun builtins
// (unpatchable), so http spans come from wrapFetch. start() installs the
// global provider, ALS context manager, and W3C propagator - all three are
// required for inject/extract to work. Export failures are silent without
// a diag logger.
let sdk: NodeSDK | undefined;
if (config.OTEL_ENABLED) {
  diag.setLogger(new DiagConsoleLogger(), DiagLogLevel.ERROR);
  wrapFetch({ allowsBaggageEgress: baggageEgressAllowed });
  sdk = new NodeSDK({
    resource: resourceFromAttributes({
      "service.name": config.OTEL_SERVICE_NAME,
      "deployment.environment.name": process.env.NODE_ENV ?? "development",
      // gateway routes app logs to their own stream on this attr (ADR 0012
      // contract); unstamped signals would land in the default catch-all
      "oo.stream": "apps",
    }),
    // Later detectors win: env last so OTEL_RESOURCE_ATTRIBUTES overrides
    // host.name without discarding detected host/process metadata.
    resourceDetectors: [hostDetector, processDetector, envDetector],
    // Providing metricReaders/spanProcessors/logRecordProcessors disables
    // this SDK's exporter auto-configuration, so the batch processors are
    // wired explicitly next to the baggage copiers.
    metricReaders: [
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter({
          url: `${config.OTEL_EXPORTER_OTLP_ENDPOINT}/v1/metrics`,
        }),
        // 15s keeps the active-streams gauge live on dashboards; the six
        // x_2pm.stream families make the volume trivial.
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
    // pg: in-span queries trace, background never spams. pino: every record
    // gains trace context and ships to the logs SDK; patching needs the
    // require seam in lib/log.ts.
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
    // the fatal path must still exit if logging itself is broken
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
  void Promise.all([runtimeConfig.close(), kv.close()]).finally(() => {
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

// Live infra-kv state must never gate serving: retries and the ready gate
// degrade the feature, not the app.
if (kvEnabled()) {
  void kvStart();
}

// The boot line, carrying the masked env summary (an invalid env never gets
// this far: lib/config renders the table and exits at import).
const report = buildEnvReport();
Logger.info(
  {
    port: config.PORT,
    capEnabled: config.CAP_SECRET.length > 0,
    arcEnabled: config.ARCJET_KEY.length > 0,
    env: Object.fromEntries(
      report.rows.map((r) => [r.key, { value: r.display, source: r.source }]),
    ),
  },
  "starting",
);
