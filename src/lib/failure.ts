import {
  context,
  propagation,
  type Span,
  SpanKind,
  type SpanOptions,
  SpanStatusCode,
} from "@opentelemetry/api";

import { AppError, ErrorCode, ERRORS } from "./errors";
import { Logger } from "./log";
import { tracer } from "./otel";

/** Emit the registered event for a known failure, or the request catch-all. */
export const logFailure = (err: unknown): void => {
  if (err instanceof AppError && err.code === ErrorCode.CAP_VERIFY_FAILED) {
    Logger.abuseProtectionFailed({
      operation:
        err.context.operation === "api.rx-claims"
          ? "api.rx-claims"
          : "email-addresses.request-code",
      provider: "cap",
      outcome: "failed_closed",
      err: err.message,
      code: err.code,
      ...err.context,
    });
    return;
  }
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
  options: SpanOptions = {},
): Promise<T | Response> =>
  tracer.startActiveSpan(name, options, async (span) => {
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

/**
 * Serves one exact path as a SERVER span under the request's W3C context.
 */
export const withServerBoundary = (
  name: string,
  req: Request,
  work: (span: Span) => Promise<Response>,
): Promise<Response> => {
  const parent = propagation.extract(
    context.active(),
    Object.fromEntries(req.headers),
  );
  const { pathname } = new URL(req.url);
  return tracer.startActiveSpan(
    name,
    {
      kind: SpanKind.SERVER,
      attributes: {
        "http.request.method": req.method,
        // both handlers serve one exact path, so the pathname is the route
        "http.route": pathname,
        "url.path": pathname,
      },
    },
    parent,
    async (span) => {
      try {
        const response = await work(span);
        span.setAttribute("http.response.status_code", response.status);
        if (response.status >= 500) {
          span.setStatus({ code: SpanStatusCode.ERROR });
        }
        return response;
      } catch (err) {
        span.recordException(err as Error);
        span.setStatus({ code: SpanStatusCode.ERROR });
        const response = failureResponse(err);
        span.setAttribute("http.response.status_code", response.status);
        return response;
      } finally {
        span.end();
      }
    },
  );
};
