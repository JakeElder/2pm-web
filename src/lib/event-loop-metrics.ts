import { monitorEventLoopDelay } from "node:perf_hooks";

import { metrics } from "@opentelemetry/api";

const meter = metrics.getMeter("2pm-web");
const delay = monitorEventLoopDelay({ resolution: 1 });
let started = false;

export const startEventLoopMetrics = (): void => {
  if (started) {
    return;
  }
  started = true;
  delay.enable();
  meter
    .createObservableGauge("x_2pm.event_loop.delay_ms", {
      description: "Event-loop delay since the previous metric collection",
      unit: "ms",
    })
    .addCallback((result) => {
      if (Number.isFinite(delay.mean)) {
        result.observe(delay.mean / 1e6, { stat: "mean" });
      }
      result.observe(delay.percentile(99) / 1e6, { stat: "p99" });
      result.observe(delay.max / 1e6, { stat: "max" });
      delay.reset();
    });
};
