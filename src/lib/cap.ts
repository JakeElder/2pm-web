import { SpanKind, SpanStatusCode } from "@opentelemetry/api";

import { config } from "./config";
import { AppError, ErrorCode } from "./errors";
import type { AbuseProtectionOperation } from "./events";
import { Logger } from "./log";
import { tracer } from "./otel";

const VERIFY_TIMEOUT_MS = 5000;

type SiteverifyResponse = {
  success: boolean;
  error?: string;
};

const isSiteverifyResponse = (value: unknown): value is SiteverifyResponse => {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const body = value as Record<string, unknown>;
  return (
    typeof body.success === "boolean" &&
    (body.error === undefined || typeof body.error === "string")
  );
};

const providerFailure = (
  operation: AbuseProtectionOperation,
  status?: number,
  cause?: string,
): AppError<"CAP_VERIFY_FAILED"> =>
  new AppError(ErrorCode.CAP_VERIFY_FAILED, {
    operation,
    url: config.CAP_SITEVERIFY_URL,
    status,
    cause,
  });

/** Cap Standalone verification transport with optional evaluation diagnostics. */
export class Cap {
  /**
   * Returns false for rejected tokens and true when valid or explicitly disabled.
   * @throws AppError CAP_VERIFY_FAILED for provider and response failures.
   */
  static async verify(
    token: unknown,
    operation: AbuseProtectionOperation = "email-addresses.request-code",
  ): Promise<boolean> {
    if (!config.EMAIL_CAP_ENABLED) {
      return true;
    }
    if (typeof token !== "string" || token.length === 0) {
      return false;
    }

    return tracer.startActiveSpan(
      "cap.verify",
      {
        kind: SpanKind.CLIENT,
        attributes: {
          "abuse.protection.operation": operation,
          "abuse.protection.provider": "cap",
        },
      },
      async (span) => {
        try {
          let res: Response;
          try {
            res = await fetch(config.CAP_SITEVERIFY_URL, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({
                secret: config.CAP_SECRET,
                response: token,
              }),
              signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
            });
          } catch (err) {
            throw providerFailure(
              operation,
              undefined,
              err instanceof Error ? err.name : "unknown",
            );
          }

          if (res.status >= 500) {
            throw providerFailure(operation, res.status);
          }

          let body: unknown;
          try {
            body = await res.json();
          } catch {
            throw providerFailure(operation, res.status, "invalid_response");
          }
          if (!isSiteverifyResponse(body)) {
            throw providerFailure(operation, res.status, "invalid_response");
          }
          if (res.ok && body.success) {
            span.setAttribute("cap.result", "allowed");
            Logger.abuseProtectionEvaluated({
              operation,
              provider: "cap",
              outcome: "allowed",
            });
            return true;
          }
          if (res.status >= 400 && res.status < 500 && !body.success) {
            span.setAttribute("cap.result", "rejected");
            return false;
          }
          throw providerFailure(operation, res.status, "invalid_response");
        } catch (err) {
          span.recordException(err as Error);
          span.setStatus({
            code: SpanStatusCode.ERROR,
            message: err instanceof AppError ? err.code : "Cap verify failed",
          });
          throw err;
        } finally {
          span.end();
        }
      },
    );
  }
}
