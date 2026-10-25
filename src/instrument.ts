import { diag, DiagConsoleLogger, DiagLogLevel } from "@opentelemetry/api";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { PgInstrumentation } from "@opentelemetry/instrumentation-pg";
import { PinoInstrumentation } from "@opentelemetry/instrumentation-pino";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { wrapFetch } from "./lib/otel";
import { config } from "./lib/config";
import { buildEnvReport } from "./lib/env";
import { Logger } from "./lib/log";

// Preloaded ahead of waku (bun --preload in dev/start): the SDK registers
// before vite loads any app module. fetch and Bun.serve are bun builtins
// (unpatchable), so http spans come from wrapFetch. start() installs the
// global provider, ALS context manager, and W3C propagator - all three are
// required for inject/extract to work. Export failures are silent without
// a diag logger.
if (config.OTEL_ENABLED) {
  diag.setLogger(new DiagConsoleLogger(), DiagLogLevel.ERROR);
  wrapFetch();
  new NodeSDK({
    resource: resourceFromAttributes({
      "service.name": config.OTEL_SERVICE_NAME,
      "deployment.environment.name": process.env.NODE_ENV ?? "development",
      // gateway routes app logs to their own stream on this attr (ADR 0012
      // contract); unstamped signals would land in the default catch-all
      "oo.stream": "apps",
    }),
    traceExporter: new OTLPTraceExporter({
      url: `${config.OTEL_EXPORTER_OTLP_ENDPOINT}/v1/traces`,
    }),
    // pg: in-span queries trace, background never spams. pino: every record
    // gains trace context and ships to the logs SDK (auto-configured from
    // the OTLP endpoint env by sdk-node); patching needs the require seam
    // in lib/log.ts.
    instrumentations: [
      new PgInstrumentation({ requireParentSpan: true }),
      new PinoInstrumentation(),
    ],
  }).start();
  Logger.info(
    { endpoint: config.OTEL_EXPORTER_OTLP_ENDPOINT },
    "otel traces enabled",
  );
}

// The boot line, carrying the masked env summary (an invalid env never gets
// this far: lib/config renders the table and exits at import). waku's own
// "ready: Listening on ..." print passes through untouched.
const report = buildEnvReport();
Logger.info(
  {
    port: config.PORT,
    env: Object.fromEntries(
      report.rows.map((r) => [r.key, { value: r.display, source: r.source }]),
    ),
  },
  "starting",
);
