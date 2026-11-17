import { Cap } from "./cap";
import { AppError, ErrorCode, ERRORS } from "./errors";
import type { CapOperation } from "./events";
import { t } from "./i18n/t";
import { Logger } from "./log";

/** Maps Cap outcomes to operation-specific responses and rejection events;
 * provider failures fail closed. */
export class CapProtection {
  static async check(
    token: unknown,
    operation: CapOperation,
  ): Promise<Response | null> {
    try {
      if (await Cap.verify(token, operation)) {
        return null;
      }
    } catch (err) {
      if (
        !(err instanceof AppError) ||
        err.code !== ErrorCode.CAP_VERIFY_FAILED
      ) {
        throw err;
      }
      Logger.abuseProtectionFailed({
        operation,
        provider: "cap",
        outcome: "failed_closed",
        err: err.message,
        code: err.code,
        ...err.context,
      });
      const definition = ERRORS[ErrorCode.CAP_VERIFY_FAILED];
      return new Response(definition.clientMessage(), {
        status: definition.status,
      });
    }

    if (operation === "api.rx-claims") {
      Logger.event("rx.claim.rejected", { reason: "cap_invalid" });
    } else if (operation === "api.stream-slot") {
      Logger.event("stream.slot.rejected", { reason: "cap_invalid" });
    } else {
      Logger.event("email.submission.rejected", { reason: "cap_invalid" });
    }
    return new Response(t("failure.response.cap-verification-failed"), {
      status: 400,
    });
  }
}
