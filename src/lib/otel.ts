import {
  type Context,
  context,
  propagation,
  SpanKind,
  SpanStatusCode,
  trace,
  type Tracer,
} from "@opentelemetry/api";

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

export type BaggageEgressPolicy = (url: URL) => boolean;

export type WrapFetchOptions = {
  allowsBaggageEgress?: BaggageEgressPolicy;
};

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
