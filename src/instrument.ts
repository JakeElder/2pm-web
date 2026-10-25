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

if (config.OTEL_ENABLED) {
  diag.setLogger(new DiagConsoleLogger(), DiagLogLevel.ERROR);
  wrapFetch();
  new NodeSDK({
    resource: resourceFromAttributes({
      "service.name": config.OTEL_SERVICE_NAME,
      "deployment.environment.name": process.env.NODE_ENV ?? "development",
      "oo.stream": "apps",
    }),
    traceExporter: new OTLPTraceExporter({
      url: `${config.OTEL_EXPORTER_OTLP_ENDPOINT}/v1/traces`,
    }),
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
