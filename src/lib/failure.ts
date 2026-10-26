import { SpanStatusCode, type Span } from "@opentelemetry/api";
import { AppError, ERRORS, type ErrorCode } from "./errors";
import { t } from "./i18n/t";
import { Logger } from "./log";
import { tracer } from "./otel";

export const logFailure = (err: unknown): void => {
  if (err instanceof AppError) {
    const definition = ERRORS[err.code as ErrorCode];
    Logger.event(definition.event, {
      err: err.message,
      code: err.code,
      ...err.context,
    });
    return;
  }
  Logger.event("server.request.failed", { err: String(err) });
};

export const failureResponse = (err: unknown): Response => {
  logFailure(err);
  if (err instanceof AppError) {
    const definition = ERRORS[err.code as ErrorCode];
    return new Response(definition.clientMessage(), {
      status: definition.status,
    });
  }
  return new Response(t("failure.response.internal-error"), { status: 500 });
};

export const withFailureBoundary = <T>(
  name: string,
  work: (span: Span) => Promise<T>,
): Promise<T | Response> =>
  tracer.startActiveSpan(name, async (span) => {
    try {
      return await work(span);
    } catch (err) {
      span.recordException(err as Error);
      span.setStatus({ code: SpanStatusCode.ERROR });
      return failureResponse(err);
    } finally {
      span.end();
    }
  });
