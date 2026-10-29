import {
  context,
  propagation,
  type Span,
  SpanKind,
  type SpanOptions,
  SpanStatusCode,
} from "@opentelemetry/api";

import { AppError, ErrorCode, ERRORS } from "./errors";
import { t } from "./i18n/t";
import { Logger } from "./log";
import { tracer } from "./otel";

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
