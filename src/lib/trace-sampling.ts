import { createHash } from "node:crypto";

import type { Span } from "@opentelemetry/api";

export const DEFAULT_TRACE_DOMAIN_PREFIX = "2pm-trace";

/** Maps a stable, non-personal identifier to the collector's normal cohort. */
export const traceSampleBucket = (
  stableID: string,
  domainPrefix = DEFAULT_TRACE_DOMAIN_PREFIX,
): number => {
  const digest = createHash("sha256")
    .update(`${domainPrefix}-v1:${stableID}`, "utf8")
    .digest();
  const firstEightBytes = digest.readBigUInt64BE(0);
  return Number(firstEightBytes % 10_000n);
};

/** Stamps a request root, replacing the trace fallback once a session exists. */
export const stampInteractiveSpan = (
  span: Span,
  stableID?: string,
  domainPrefix = DEFAULT_TRACE_DOMAIN_PREFIX,
): void => {
  const id = stableID ?? span.spanContext().traceId;
  span.setAttributes({
    "telemetry.class": "interactive",
    "telemetry.sample.bucket": traceSampleBucket(id, domainPrefix),
  });
};
