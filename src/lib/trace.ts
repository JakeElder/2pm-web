import {
  context,
  diag,
  DiagConsoleLogger,
  DiagLogLevel,
  propagation,
  trace,
  type Tracer,
} from "@opentelemetry/api";
import { config } from "./config";
import { Logger } from "./log";

let ready: Promise<void> | null = null;

const ensureSdk = (): Promise<void> => {
  if (ready) return ready;
  ready = (async () => {
    if (!config.OTEL_ENABLED) return;
    diag.setLogger(new DiagConsoleLogger(), DiagLogLevel.ERROR);
    const { WebTracerProvider, BatchSpanProcessor, StackContextManager } =
      await import("@opentelemetry/sdk-trace-web");
    const { OTLPTraceExporter } =
      await import("@opentelemetry/exporter-trace-otlp-http");
    const { resourceFromAttributes } = await import("@opentelemetry/resources");
    const provider = new WebTracerProvider({
      resource: resourceFromAttributes({
        "service.name": config.OTEL_SERVICE_NAME,
      }),
      spanProcessors: [
        new BatchSpanProcessor(
          new OTLPTraceExporter({
            url: `${config.OTEL_EXPORTER_OTLP_ENDPOINT}/v1/traces`,
          }),
        ),
      ],
    });
    trace.setGlobalTracerProvider(provider);
    context.setGlobalContextManager(new StackContextManager());
    Logger.info(
      { endpoint: config.OTEL_EXPORTER_OTLP_ENDPOINT },
      "otel traces enabled",
    );
  })();
  return ready;
};

export const tracer: Tracer = trace.getTracer("2pm-web");

export const initTrace = (): Promise<void> => ensureSdk();

export const injectTrace = (headers: Record<string, string>): void => {
  propagation.inject(context.active(), headers);
};
