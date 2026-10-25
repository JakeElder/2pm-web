import { diag, DiagConsoleLogger, DiagLogLevel } from "@opentelemetry/api";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { PgInstrumentation } from "@opentelemetry/instrumentation-pg";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { pino } from "pino";
import { wrapFetch } from "./lib/otel";
import { config } from "./lib/config";

// Preloaded ahead of waku (bun --preload in dev/start): the SDK registers
// before vite loads any app module. pg is the only auto-instrumentation:
// fetch and Bun.serve are bun builtins (unpatchable), so http spans come
// from wrapFetch. requireParentSpan: unparented queries (none today) would
// be noise. start() installs the global provider,
// ALS context manager, and W3C propagator - all three are required for
// inject/extract to work. Export failures are silent without a diag logger.
// pino directly: Logger pulls pino-pretty, a devDep absent in the prod image.
if (config.OTEL_ENABLED) {
  diag.setLogger(new DiagConsoleLogger(), DiagLogLevel.ERROR);
  wrapFetch();
  new NodeSDK({
    resource: resourceFromAttributes({
      "service.name": config.OTEL_SERVICE_NAME,
    }),
    traceExporter: new OTLPTraceExporter({
      url: `${config.OTEL_EXPORTER_OTLP_ENDPOINT}/v1/traces`,
    }),
    instrumentations: [new PgInstrumentation({ requireParentSpan: true })],
  }).start();
  pino().info(
    { endpoint: config.OTEL_EXPORTER_OTLP_ENDPOINT },
    "otel traces enabled",
  );
}
