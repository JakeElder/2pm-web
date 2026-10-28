import arcjet, {
  type ArcjetDecision,
  type ArcjetMode,
  type ArcjetNodeRequest,
  type ClientIpDetails,
  protectSignup,
  slidingWindow,
} from "@arcjet/node";

import { config } from "./config";
import type { AbuseProtectionOperation } from "./events";
import { Logger } from "./log";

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

const logFailure = (
  operation: AbuseProtectionOperation,
  err?: unknown,
  decisionId?: string,
): void => {
  Logger.abuseProtectionFailed({
    operation,
    provider: "arcjet",
    outcome: "failed_open",
    err:
      err === undefined
        ? "decision_error"
        : err instanceof Error
          ? err.name
          : "unknown",
    decisionId,
  });
};

const logDecisionError = (
  operation: AbuseProtectionOperation,
  decision: ArcjetDecision,
): boolean => {
  if (!decision.isErrored()) {
    return false;
  }
  logFailure(operation, undefined, decision.id);
  return true;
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
    try {
      const request = asNodeRequest(req);
      const ip = submissionProtection.clientIpDetails(request);
      const decision = await submissionProtection.protect(request, { email });
      if (logDecisionError("email-addresses.request-code", decision)) {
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
      logFailure("email-addresses.request-code", err);
      return null;
    }
  }

  static async checkVerification(req: Request): Promise<Response | null> {
    if (!verificationProtection) {
      return null;
    }
    try {
      const request = asNodeRequest(req);
      const ip = verificationProtection.clientIpDetails(request);
      const decision = await verificationProtection.protect(request);
      if (logDecisionError("email-addresses.verify-code", decision)) {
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
      logFailure("email-addresses.verify-code", err);
      return null;
    }
  }
}
