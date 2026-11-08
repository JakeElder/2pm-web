import { metrics } from "@opentelemetry/api";

// One meter for the app, mirroring the tracer in lib/otel: no-op
// instruments until the preloaded SDK registers the provider.
const meter = metrics.getMeter("2pm-web");

// x_2pm follows the product token convention: identifiers cannot start with
// a digit, and '-' is not valid in PromQL after OO flattens dots.
/** The only metric attribute stream instruments carry: how the stream ended. */
export type StreamOutcome = "complete" | "client-disconnect" | "upstream-error";

let active = 0;
meter
  .createObservableGauge("x_2pm.stream.active", {
    description: "GET /api/stream proxy streams currently in flight",
    unit: "1",
  })
  .addCallback((result) => result.observe(active));

const starts = meter.createCounter("x_2pm.stream.starts", {
  description: "GET /api/stream proxy stream requests accepted",
  unit: "1",
});
const outcomes = meter.createCounter("x_2pm.stream.outcomes", {
  description:
    "Ended proxy streams by outcome (complete, client-disconnect, upstream-error)",
  unit: "1",
});
const bytes = meter.createCounter("x_2pm.stream.bytes", {
  description: "Audio bytes relayed to clients",
  unit: "By",
});
// ttfb and duration ship as sum/count counter pairs, not histograms: the
// OO query surface has no verified histogram ingest, and the pair carries
// the panel formula rate(sum)/rate(count).
const ttfbSum = meter.createCounter("x_2pm.stream.ttfb.sum", {
  description: "Sum of seconds from request start to first relayed body chunk",
  unit: "s",
});
const ttfbCount = meter.createCounter("x_2pm.stream.ttfb.count", {
  description: "Streams that relayed at least one body chunk",
  unit: "1",
});
const durationSum = meter.createCounter("x_2pm.stream.duration.sum", {
  description: "Sum of proxy stream lifetimes in seconds",
  unit: "s",
});
const durationCount = meter.createCounter("x_2pm.stream.duration.count", {
  description: "Ended proxy streams",
  unit: "1",
});

export type StreamMetrics = {
  /** Records one relayed chunk; the first chunk closes the TTFB window. */
  onBytes: (byteLength: number) => void;
  /**
   * Ends the stream: decrements active and records duration + outcome
   * exactly once. Returns false when the stream already ended, so a caller
   * racing a cancel can skip controller teardown.
   */
  end: (outcome: StreamOutcome) => boolean;
};

export const beginStreamMetrics = (): StreamMetrics => {
  active += 1;
  starts.add(1);
  const startedAt = performance.now();
  let sawFirstChunk = false;
  let ended = false;
  return {
    onBytes(byteLength) {
      bytes.add(byteLength);
      if (!sawFirstChunk) {
        sawFirstChunk = true;
        ttfbSum.add((performance.now() - startedAt) / 1000);
        ttfbCount.add(1);
      }
    },
    end(outcome) {
      if (ended) {
        return false;
      }
      ended = true;
      active -= 1;
      durationSum.add((performance.now() - startedAt) / 1000);
      durationCount.add(1);
      outcomes.add(1, { outcome });
      return true;
    },
  };
};
