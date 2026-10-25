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

// The API's ProxyTracer is a no-op until an SDK registers, so callers
// never branch on OTEL_ENABLED. The SDK loads by dynamic import: the otel
// packages pull node builtins, and this keeps them out of vite's dep
// scanner and the bundle whenever tracing is disabled.
let ready: Promise<void> | null = null;

const ensureSdk = (): Promise<void> => {
  if (ready) return ready;
  ready = (async () => {
    if (!config.OTEL_ENABLED) return;
    // export failures are silent without a diag logger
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
    // Register on THIS module's api copy, not register(): vite dev loads
    // a second @opentelemetry/api for the sdk's own imports, and the
    // global registry is per-copy - register() leaves our callers'
    // copy providerless (non-recording spans, silent).
    trace.setGlobalTracerProvider(provider);
    context.setGlobalContextManager(new StackContextManager());
    Logger.info(
      { endpoint: config.OTEL_EXPORTER_OTLP_ENDPOINT },
      "otel traces enabled",
    );
  })();
  return ready;
};

// sdk-trace-web's stack context manager, not sdk-trace-node's ALS: bun's
// async_hooks coverage is the flake surface, and the callback-shaped spans
// here never need cross-hop async context.
/** One tracer for the app; span names carry the structure. */
export const tracer: Tracer = trace.getTracer("2pm-web");

/**
 * Registers the SDK on first call, then no-ops. Waku has no server entry
 * hook, so routes call this per request.
 */
export const initTrace = (): Promise<void> => ensureSdk();

/** Injects the W3C traceparent of the active span into outbound headers. */
export const injectTrace = (headers: Record<string, string>): void => {
  propagation.inject(context.active(), headers);
};
