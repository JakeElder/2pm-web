import { AppError, ERRORS, ErrorCode } from "./errors";
import { t } from "./i18n/t";
import { Logger } from "./log";

export const failureResponse = (err: unknown): Response => {
  if (err instanceof AppError && err.code === ErrorCode.MAILER_POST_FAILED) {
    const definition = ERRORS[ErrorCode.MAILER_POST_FAILED];
    Logger.event(definition.event, {
      err: err.message,
      ...err.context,
    });
    return new Response(definition.clientMessage, {
      status: definition.status,
    });
  }

  Logger.event("server.request.failed", { err: String(err) });
  return new Response(t("failure.response.internal-error"), { status: 500 });
};
