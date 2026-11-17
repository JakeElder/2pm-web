import {
  type Context,
  context,
  propagation,
  SpanKind,
  SpanStatusCode,
  trace,
  type Tracer,
} from "@opentelemetry/api";

/** One app tracer. The API proxy is a no-op until the preloaded SDK registers,
 * so callers never branch on OTEL_ENABLED. */
export const tracer: Tracer = trace.getTracer("2pm-web");

export const withOperationSpan = <T>(
  name: string,
  work: () => Promise<T>,
  parentContext: Context = context.active(),
): Promise<T> =>
  tracer.startActiveSpan(
    name,
    { kind: SpanKind.INTERNAL },
    parentContext,
    async (span) => {
      try {
        return await work();
      } catch (err) {
        span.recordException(err as Error);
        span.setStatus({ code: SpanStatusCode.ERROR });
        throw err;
      } finally {
        span.end();
      }
    },
  );

/** Decides per request whether the baggage header may leave the process. */
export type BaggageEgressPolicy = (url: URL) => boolean;

export type WrapFetchOptions = {
  /** Omitted policy denies baggage egress everywhere. */
  allowsBaggageEgress?: BaggageEgressPolicy;
};

/** Wraps native Bun fetch, which module instrumentation cannot see, to add CLIENT
 * spans and traceparent. Baggage is removed unless the egress policy allows it.
 * Called once by the preload when tracing is enabled. */
export const wrapFetch = (options: WrapFetchOptions = {}): void => {
  const allowsBaggageEgress = options.allowsBaggageEgress ?? (() => false);
  const original = globalThis.fetch;
  globalThis.fetch = (async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    const url = new URL(input instanceof Request ? input.url : input);
    const method = (
      init?.method ?? (input instanceof Request ? input.method : "GET")
    ).toUpperCase();
    return tracer.startActiveSpan(
      `http.${method.toLowerCase()}`,
      {
        kind: SpanKind.CLIENT,
        attributes: {
          "http.request.method": method,
          "server.address": url.host,
          "url.path": url.pathname,
        },
      },
      async (span) => {
        const headers = new Headers(
          input instanceof Request ? input.headers : init?.headers,
        );
        // Headers needs set(); the default setter would assign a class property.
        propagation.inject(context.active(), headers, {
          set: (h, k, v) => h.set(k, v),
        });
        if (!allowsBaggageEgress(url)) {
          headers.delete("baggage");
        }
        try {
          const res =
            input instanceof Request
              ? await original(new Request(input, { headers }))
              : await original(input, { ...init, headers });
          span.setAttribute("http.response.status_code", res.status);
          if (res.status >= 500) {
            span.setStatus({ code: SpanStatusCode.ERROR });
          }
          return res;
        } catch (err) {
          span.recordException(err as Error);
          span.setStatus({ code: SpanStatusCode.ERROR });
          throw err;
        } finally {
          span.end();
        }
      },
    );
  }) as typeof fetch;
};
