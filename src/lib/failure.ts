import {
  context,
  propagation,
  type Span,
  SpanKind,
  type SpanOptions,
  SpanStatusCode,
} from "@opentelemetry/api";

import { config } from "./config";
import { withE2EBaggage } from "./e2e-baggage";
import { AppError, ErrorCode, ERRORS } from "./errors";
import { t } from "./i18n/t";
import { Logger } from "./log";
import { tracer } from "./otel";
import {
  getRequestRootSpan,
  getRequestSessionId,
  runWithRequestRoot,
} from "./session-request";
import { stampInteractiveSpan } from "./trace-sampling";

/** Emits the registered event for a known failure or the request catch-all. */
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

/** Converts a thrown failure into its registered event and client-safe response.
 * Call inside the active span so the emitted event retains trace context. */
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

/** Runs one operation with span exception recording and one failure event. */
export const withFailureBoundary = <T>(
  name: string,
  work: (span: Span) => Promise<T>,
  options: SpanOptions = {},
): Promise<T | Response> =>
  tracer.startActiveSpan(name, options, async (span) => {
    try {
      const result = await work(span);
      if (result instanceof Response && result.status >= 500) {
        span.setStatus({ code: SpanStatusCode.ERROR });
      }
      return result;
    } catch (err) {
      span.recordException(err as Error);
      span.setStatus({ code: SpanStatusCode.ERROR });
      return failureResponse(err);
    } finally {
      span.end();
    }
  });

/** Serves one exact path as a SERVER span under the request's W3C context. */
export const withServerBoundary = (
  name: string,
  req: Request,
  work: (span: Span) => Promise<Response>,
  options: { ownsSamplingRoot?: boolean } = {},
): Promise<Response> => {
  const parent = withE2EBaggage(
    propagation.extract(context.active(), Object.fromEntries(req.headers)),
  );
  const { pathname } = new URL(req.url);
  return tracer.startActiveSpan(
    name,
    {
      kind: SpanKind.SERVER,
      attributes: {
        "http.request.method": req.method,
        // Exact internal paths keep the route attribute low-cardinality.
        "http.route": pathname,
        "url.path": pathname,
      },
    },
    parent,
    async (span) => {
      const ownsSamplingRoot =
        !getRequestRootSpan() && options.ownsSamplingRoot !== false;
      const execute = async (): Promise<Response> => {
        if (ownsSamplingRoot) {
          stampInteractiveSpan(
            span,
            getRequestSessionId(),
            config.TELEMETRY_TRACE_DOMAIN_PREFIX,
          );
        }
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
      };
      return ownsSamplingRoot ? runWithRequestRoot(span, execute) : execute();
    },
  );
};
