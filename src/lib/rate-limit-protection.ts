import { isIP } from "node:net";

import { SpanKind } from "@opentelemetry/api";

import type { AbuseProtectionOperation } from "./events";
import { Logger } from "./log";
import { tracer } from "./otel";
import { runtimeConfig } from "./runtime-config";
import { runtimeConfigKeys } from "./runtime-config-keys";
import { appValkey } from "./valkey";

const configKeys = {
  "email-addresses.request-code": "rate-limit.email-addresses.request-code",
  "api.rx-claims": "rate-limit.api.rx-claims",
  "hearts.click": "rate-limit.hearts.click",
} as const satisfies Record<
  AbuseProtectionOperation,
  keyof typeof runtimeConfigKeys
>;

type Consumption = {
  consumedPoints: number;
  remainingPoints: number;
  msBeforeNext: number;
};

const clientIp = (req: Request): string | null => {
  const value = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return value && isIP(value) ? value : null;
};

const seconds = (milliseconds: number): number =>
  Math.max(1, Math.ceil(milliseconds / 1000));

const logRejection = (operation: AbuseProtectionOperation): void => {
  if (operation === "email-addresses.request-code") {
    Logger.event("email.submission.rejected", { reason: "rate_limited" });
  } else if (operation === "api.rx-claims") {
    Logger.event("rx.claim.rejected", { reason: "rate_limited" });
  } else {
    Logger.event("hearts.click.rejected", { reason: "rate_limited" });
  }
};

const logEvaluation = (
  operation: AbuseProtectionOperation,
  points: number,
  result: Consumption,
  dryRun: boolean,
): void => {
  Logger.abuseProtectionEvaluated({
    operation,
    provider: "valkey",
    outcome: dryRun ? "dry_run" : "allowed",
    rateLimit: {
      max: points,
      remaining: result.remainingPoints,
      reset: seconds(result.msBeforeNext),
    },
  });
};

const consume = async (
  operation: AbuseProtectionOperation,
  ip: string,
  policy: {
    mode: "off" | "dry-run" | "live";
    points: number;
    durationSeconds: number;
    blockDurationSeconds: number;
  },
): Promise<Consumption> => {
  const valkey = appValkey();
  const key = `2pm-web:rate-limit:${operation}:${ip}`;
  const result = await valkey
    .multi()
    .incrby(key, 1)
    .pexpire(key, policy.durationSeconds * 1000, "NX")
    .pttl(key)
    .exec();
  if (!result) {
    throw new Error("Valkey rate-limit transaction returned no result");
  }
  const transactionError = result.find(([error]) => error)?.[0];
  if (transactionError) {
    throw transactionError;
  }
  const consumedPoints = Number(result[0]?.[1]);
  let msBeforeNext = Number(result[2]?.[1]);
  if (
    consumedPoints === policy.points + 1 &&
    policy.blockDurationSeconds > 0 &&
    policy.mode === "live"
  ) {
    msBeforeNext = policy.blockDurationSeconds * 1000;
    await valkey.set(key, consumedPoints, "PX", msBeforeNext);
  }
  return {
    consumedPoints,
    remainingPoints: Math.max(policy.points - consumedPoints, 0),
    msBeforeNext,
  };
};

/** Per-IP abuse throttle; missing client IPs and store failures fail open. */
export class RateLimitProtection {
  static async check(
    req: Request,
    operation: AbuseProtectionOperation,
  ): Promise<Response | null> {
    const policy = runtimeConfig.get(configKeys[operation]);
    if (policy.mode === "off") {
      return null;
    }
    return tracer.startActiveSpan(
      "rate_limit.consume",
      {
        kind: SpanKind.CLIENT,
        attributes: {
          "abuse.protection.operation": operation,
          "abuse.protection.provider": "valkey",
          "rate_limit.mode": policy.mode,
          "rate_limit.points": policy.points,
          "rate_limit.duration_seconds": policy.durationSeconds,
        },
      },
      async (span) => {
        try {
          const ip = clientIp(req);
          if (!ip) {
            span.setAttribute("abuse.protection.outcome", "failed_open");
            Logger.abuseProtectionFailed({
              operation,
              provider: "valkey",
              outcome: "failed_open",
              err: "client_ip_missing",
            });
            return null;
          }
          const result = await consume(operation, ip, policy);
          span.setAttribute(
            "rate_limit.remaining_points",
            result.remainingPoints,
          );
          span.setAttribute("rate_limit.ms_before_next", result.msBeforeNext);
          if (result.consumedPoints > policy.points) {
            if (policy.mode === "dry-run") {
              span.setAttribute("abuse.protection.outcome", "dry_run");
              logEvaluation(operation, policy.points, result, true);
              return null;
            }
            span.setAttribute("abuse.protection.outcome", "denied");
            logRejection(operation);
            return new Response("too many requests", {
              status: 429,
              headers: { "Retry-After": String(seconds(result.msBeforeNext)) },
            });
          }
          span.setAttribute(
            "abuse.protection.outcome",
            policy.mode === "dry-run" ? "dry_run" : "allowed",
          );
          logEvaluation(
            operation,
            policy.points,
            result,
            policy.mode === "dry-run",
          );
          return null;
        } catch (err) {
          span.setAttribute("abuse.protection.outcome", "failed_open");
          if (err instanceof Error) {
            span.recordException(err);
          }
          Logger.abuseProtectionFailed({
            operation,
            provider: "valkey",
            outcome: "failed_open",
            err: err instanceof Error ? err.name : "unknown",
          });
          return null;
        } finally {
          span.end();
        }
      },
    );
  }
}
