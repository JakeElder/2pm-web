import { metrics } from "@opentelemetry/api";

const meter = metrics.getMeter("2pm-web");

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
  onBytes: (byteLength: number) => void;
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
