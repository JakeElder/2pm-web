import arcjet, {
  type ArcjetDecision,
  type ArcjetNodeRequest,
  type ClientIpDetails,
} from "@arcjet/node";
import { SpanKind } from "@opentelemetry/api";

import type {
  AbuseProtectionErrorReason,
  AbuseProtectionErrorStage,
  AbuseProtectionOperation,
} from "./events";
import { Logger } from "./log";
import { tracer } from "./otel";

export type ArcjetClient = ReturnType<typeof arcjet>;

export type ArcjetOutcome =
  | { status: "disabled" | "allowed" | "error" }
  | { status: "denied"; decision: ArcjetDecision };

const asNodeRequest = (req: Request): ArcjetNodeRequest => {
  const headers = Object.fromEntries(req.headers);
  delete headers.authorization;
  delete headers.cookie;
  delete headers["proxy-authorization"];
  return { headers, method: req.method, url: req.url };
};

type FailureDetails = {
  errorStage: AbuseProtectionErrorStage;
  errorReason: AbuseProtectionErrorReason;
};

const decisionFailure = (decision: ArcjetDecision): FailureDetails => {
  const message = decision.reason.isError() ? decision.reason.message : "";
  const errorReason = /client IP address is missing|`ip` value was empty/i.test(
    message,
  )
    ? "client_ip_missing"
    : /user-agent.*(?:required|must be set)/i.test(message)
      ? "user_agent_missing"
      : "provider_error";
  const errorStage = message.startsWith("Failed to build fingerprint")
    ? "fingerprint"
    : decision.results.some((result) => result.conclusion === "ERROR")
      ? "local_rule"
      : "remote_decision";
  return { errorStage, errorReason };
};

const protectWithSpan = (
  operation: AbuseProtectionOperation,
  ip: ClientIpDetails,
  protect: () => Promise<ArcjetDecision>,
): Promise<ArcjetDecision> =>
  tracer.startActiveSpan(
    "arcjet.protect",
    {
      kind: SpanKind.CLIENT,
      attributes: {
        "abuse.protection.operation": operation,
        "abuse.protection.provider": "arcjet",
        "abuse.protection.ip_provenance": ip.provenance,
        "abuse.protection.ip_verified": ip.verified,
      },
    },
    async (span) => {
      try {
        const decision = await protect();
        span.setAttribute("arcjet.decision.id", decision.id);
        span.setAttribute("arcjet.decision.conclusion", decision.conclusion);
        if (decision.isErrored()) {
          const details = decisionFailure(decision);
          span.setAttribute("arcjet.error.stage", details.errorStage);
          span.setAttribute("arcjet.error.reason", details.errorReason);
          Logger.abuseProtectionFailed({
            operation,
            provider: "arcjet",
            outcome: "failed_open",
            err: "decision_error",
            decisionId: decision.id,
            ...details,
            ipProvenance: ip.provenance,
            ipVerified: ip.verified,
          });
        }
        return decision;
      } catch (err) {
        span.recordException(err as Error);
        span.setAttribute("arcjet.error.stage", "remote_decision");
        span.setAttribute("arcjet.error.reason", "provider_error");
        throw err;
      } finally {
        span.end();
      }
    },
  );

const logFailure = (
  operation: AbuseProtectionOperation,
  err: unknown,
  ip?: ClientIpDetails,
): void => {
  Logger.abuseProtectionFailed({
    operation,
    provider: "arcjet",
    outcome: "failed_open",
    err: err instanceof Error ? err.name : "unknown",
    errorStage: "remote_decision",
    errorReason: "provider_error",
    ipProvenance: ip?.provenance,
    ipVerified: ip?.verified,
  });
};

const logEvaluation = (
  operation: AbuseProtectionOperation,
  decision: ArcjetDecision,
  ip: ClientIpDetails,
): void => {
  const rateLimitReason = decision.results.find((result) =>
    result.reason.isRateLimit(),
  )?.reason;
  Logger.abuseProtectionEvaluated({
    operation,
    provider: "arcjet",
    outcome: decision.results.some((result) => result.state === "DRY_RUN")
      ? "dry_run"
      : "allowed",
    decisionId: decision.id,
    rules: decision.results.map((result) => ({
      type: result.reason.type ?? "UNKNOWN",
      state: result.state,
      conclusion: result.conclusion,
    })),
    rateLimit: rateLimitReason?.isRateLimit()
      ? {
          max: rateLimitReason.max,
          remaining: rateLimitReason.remaining,
          reset: rateLimitReason.reset,
        }
      : undefined,
    ipProvenance: ip.provenance,
    ipVerified: ip.verified,
  });
};

/** Reports provider outcomes separately so route policy owns fail-open behavior. */
export const protectRequest = async (
  client: ArcjetClient | undefined,
  req: Request,
  operation: AbuseProtectionOperation,
  props?: { email: string },
): Promise<ArcjetOutcome> => {
  if (!client) {
    return { status: "disabled" };
  }
  let ip: ClientIpDetails | undefined;
  try {
    const request = asNodeRequest(req);
    ip = client.clientIpDetails(request);
    const decision = await protectWithSpan(operation, ip, () =>
      client.protect(request, props),
    );
    if (decision.isErrored()) {
      return { status: "error" };
    }
    if (!decision.isDenied()) {
      logEvaluation(operation, decision, ip);
      return { status: "allowed" };
    }
    return { status: "denied", decision };
  } catch (err) {
    logFailure(operation, err, ip);
    return { status: "error" };
  }
};
