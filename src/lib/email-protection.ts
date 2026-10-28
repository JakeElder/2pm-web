import arcjet, {
  type ArcjetDecision,
  type ArcjetMode,
  type ArcjetNodeRequest,
  type ClientIpDetails,
  protectSignup,
  slidingWindow,
} from "@arcjet/node";
import { SpanKind, SpanStatusCode } from "@opentelemetry/api";

import { config } from "./config";
import type {
  AbuseProtectionErrorReason,
  AbuseProtectionErrorStage,
  AbuseProtectionOperation,
} from "./events";
import { Logger } from "./log";
import { tracer } from "./otel";

const mode: ArcjetMode = config.ARCJET_MODE === "DRY_RUN" ? "DRY_RUN" : "LIVE";
const proxies = config.ARCJET_PROXIES.split(",")
  .map((proxy) => proxy.trim())
  .filter((proxy) => proxy.length > 0);

const submissionProtection = config.ARCJET_KEY
  ? arcjet({
      key: config.ARCJET_KEY,
      proxies,
      rules: [
        protectSignup({
          email: {
            mode,
            deny: ["DISPOSABLE", "INVALID", "NO_MX_RECORDS"],
          },
          bots: {
            mode,
            allow: [],
          },
          rateLimit: {
            mode,
            characteristics: ["ip.src"],
            interval: 600,
            max: 5,
          },
        }),
      ],
    })
  : undefined;

const verificationProtection = config.ARCJET_KEY
  ? arcjet({
      key: config.ARCJET_KEY,
      proxies,
      rules: [
        slidingWindow({
          mode,
          characteristics: ["ip.src"],
          interval: 600,
          max: 10,
        }),
      ],
    })
  : undefined;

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
          span.setStatus({
            code: SpanStatusCode.ERROR,
            message: details.errorReason,
          });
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
        span.setStatus({
          code: SpanStatusCode.ERROR,
          message: "Arcjet request failed",
        });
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

/** POST-only Arcjet gates; an absent key leaves both routes unchanged. */
export class EmailProtection {
  static async checkSubmission(
    req: Request,
    email: string,
  ): Promise<Response | null> {
    if (!submissionProtection) {
      return null;
    }
    let ip: ClientIpDetails | undefined;
    try {
      const request = asNodeRequest(req);
      ip = submissionProtection.clientIpDetails(request);
      const decision = await protectWithSpan(
        "email-addresses.request-code",
        ip,
        () => submissionProtection.protect(request, { email }),
      );
      if (decision.isErrored()) {
        return null;
      }
      if (!decision.isDenied()) {
        logEvaluation("email-addresses.request-code", decision, ip);
        return null;
      }
      if (decision.reason.isRateLimit()) {
        Logger.event("email.submission.rejected", {
          reason: "arcjet_rate_limited",
        });
        return new Response("too many requests", { status: 429 });
      }
      if (decision.reason.isEmail()) {
        Logger.event("email.submission.rejected", {
          reason: "arcjet_email",
        });
        return new Response("email address rejected", { status: 400 });
      }
      Logger.event("email.submission.rejected", { reason: "arcjet_bot" });
      return new Response("submission rejected", { status: 403 });
    } catch (err) {
      logFailure("email-addresses.request-code", err, ip);
      return null;
    }
  }

  static async checkVerification(req: Request): Promise<Response | null> {
    if (!verificationProtection) {
      return null;
    }
    let ip: ClientIpDetails | undefined;
    try {
      const request = asNodeRequest(req);
      ip = verificationProtection.clientIpDetails(request);
      const decision = await protectWithSpan(
        "email-addresses.verify-code",
        ip,
        () => verificationProtection.protect(request),
      );
      if (decision.isErrored()) {
        return null;
      }
      if (!decision.isDenied()) {
        logEvaluation("email-addresses.verify-code", decision, ip);
        return null;
      }
      if (decision.reason.isRateLimit()) {
        Logger.event("email.verification.rejected", {
          reason: "arcjet_rate_limited",
        });
        return new Response("too many requests", { status: 429 });
      }
      Logger.event("email.verification.rejected", {
        reason: "arcjet_denied",
      });
      return new Response("verification rejected", { status: 403 });
    } catch (err) {
      logFailure("email-addresses.verify-code", err, ip);
      return null;
    }
  }
}
