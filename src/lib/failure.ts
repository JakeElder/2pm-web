import { AppError, ERRORS, ErrorCode } from "./errors";
import { Logger } from "./log";

/**
 * Convert a thrown failure into its registered event and client response.
 * Call inside the active span so the emitted event retains trace context.
 */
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
  return new Response("internal error", { status: 500 });
};
