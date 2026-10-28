import { config } from "./config";
import { AppError, ErrorCode } from "./errors";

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
  status?: number,
  cause?: string,
): AppError<"CAP_VERIFY_FAILED"> =>
  new AppError(ErrorCode.CAP_VERIFY_FAILED, {
    url: config.CAP_SITEVERIFY_URL,
    status,
    cause,
  });

/** Cap Standalone verification transport; no logging at this layer. */
export class Cap {
  /**
   * Returns false for rejected tokens and true when valid or explicitly disabled.
   * @throws AppError CAP_VERIFY_FAILED for provider and response failures.
   */
  static async verify(token: unknown): Promise<boolean> {
    if (!config.EMAIL_CAP_ENABLED) {
      return true;
    }
    if (typeof token !== "string" || token.length === 0) {
      return false;
    }

    let res: Response;
    try {
      res = await fetch(config.CAP_SITEVERIFY_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ secret: config.CAP_SECRET, response: token }),
        signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
      });
    } catch (err) {
      throw providerFailure(
        undefined,
        err instanceof Error ? err.name : "unknown",
      );
    }

    if (res.status >= 500) {
      throw providerFailure(res.status);
    }

    let body: unknown;
    try {
      body = await res.json();
    } catch {
      throw providerFailure(res.status, "invalid_response");
    }
    if (!isSiteverifyResponse(body)) {
      throw providerFailure(res.status, "invalid_response");
    }
    if (res.ok && body.success) {
      return true;
    }
    if (res.status >= 400 && res.status < 500 && !body.success) {
      return false;
    }
    throw providerFailure(res.status, "invalid_response");
  }
}
