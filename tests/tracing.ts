import { context, propagation, trace } from "@opentelemetry/api";
import { BaggageSpanProcessor } from "@opentelemetry/baggage-span-processor";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import {
  CompositePropagator,
  W3CBaggagePropagator,
  W3CTraceContextPropagator,
} from "@opentelemetry/core";
import {
  InMemorySpanExporter,
  SimpleSpanProcessor,
  TracerProvider,
} from "@opentelemetry/sdk-trace";

import { isE2EBaggageKey } from "../src/lib/e2e-baggage";

// One global provider: setGlobalTracerProvider is first-write-wins, so per-file
// exporters would be load-order dependent.
export const memory = new InMemorySpanExporter();

export const provider = new TracerProvider({
  spanProcessors: [
    // Mirror the preload: only filtered e2e baggage becomes span attributes.
    new BaggageSpanProcessor(isE2EBaggageKey),
    new SimpleSpanProcessor({ exporter: memory }),
  ],
});
trace.setGlobalTracerProvider(provider);
context.setGlobalContextManager(new AsyncLocalStorageContextManager());
// TraceContext + Baggage matches the preload SDK's default propagators.
propagation.setGlobalPropagator(
  new CompositePropagator({
    propagators: [new W3CTraceContextPropagator(), new W3CBaggagePropagator()],
  }),
);
