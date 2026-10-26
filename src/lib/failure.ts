import { SpanStatusCode, type Span } from "@opentelemetry/api";
import { AppError, ERRORS, type ErrorCode } from "./errors";
import { Logger } from "./log";
import { tracer } from "./otel";

/** Emit the registered event for a known failure, or the request catch-all. */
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

/**
 * Convert a thrown failure into its registered event and client response.
 * Call inside the active span so the emitted event retains trace context.
 */
export const failureResponse = (err: unknown): Response => {
  logFailure(err);
  if (err instanceof AppError) {
    const definition = ERRORS[err.code as ErrorCode];
    return new Response(definition.clientMessage, {
      status: definition.status,
    });
  }
  return new Response("internal error", { status: 500 });
};

/** Run one request operation with span exception recording and one failure event. */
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
