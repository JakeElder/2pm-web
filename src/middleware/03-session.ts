import {
  context,
  propagation,
  SpanKind,
  SpanStatusCode,
} from "@opentelemetry/api";
import type { MiddlewareHandler } from "hono";
import { every } from "hono/combine";
import { getCookie } from "hono/cookie";
import type { LanguageVariables } from "hono/language";
import { validate as isUuid } from "uuid";

import { config } from "../lib/config";
import { Counter } from "../lib/counter";
import { withE2EBaggage } from "../lib/e2e-baggage";
import { withFailureBoundary } from "../lib/failure";
import { detectLocale } from "../lib/i18n/detector";
import type { Locale } from "../lib/i18n/messages";
import { Session, type SessionVariables } from "../lib/session";
import { runWithRequestRoot, runWithSession } from "../lib/session-request";
import { stampInteractiveSpan } from "../lib/trace-sampling";

// Health and sessionless API routes skip propagation; email handlers create
// durable sessions locally.
const OPEN_PATHS = new Set([
  "/healthz",
  "/statusz",
  "/api/counter",
  "/api/runtime-config",
  "/api/rx-claims",
]);

// Known paths get low-cardinality span routes; everything else is unmatched.
const ROUTES = new Set([
  "/",
  "/email-addresses",
  "/email-addresses/verify",
  "/api/hearts",
  "/claim",
]);

const session: MiddlewareHandler<{
  Variables: SessionVariables & LanguageVariables;
}> = async (c, next) => {
  if (OPEN_PATHS.has(c.req.path)) {
    return next();
  }
  const cookie = getCookie(c, Session.COOKIE);
  const presented = cookie && isUuid(cookie) ? cookie : undefined;
  const route = ROUTES.has(c.req.path) ? c.req.path : "unmatched";
  const locale = c.get("language") as Locale;
  if (c.req.path === "/api/email-events") {
    if (presented) {
      c.set("sessionId", presented);
    }
    return runWithSession({ id: presented, locale }, next);
  }
  // Join caller W3C context and retain only validated e2e baggage.
  const inbound = withE2EBaggage(
    propagation.extract(
      context.active(),
      Object.fromEntries(c.req.raw.headers),
    ),
  );
  return context.with(inbound, () =>
    withFailureBoundary(
      `${c.req.method} ${route}`,
      async (span) => {
        stampInteractiveSpan(
          span,
          presented,
          config.TELEMETRY_TRACE_DOMAIN_PREFIX,
        );
        if (presented) {
          c.set("sessionId", presented);
        }
        if (
          c.req.method === "GET" &&
          (c.req.path === "/" || c.req.path === "/maintenance")
        ) {
          void Counter.increment();
        }
        await runWithRequestRoot(span, () =>
          runWithSession({ id: presented, locale }, next),
        );
        span.setAttribute("http.response.status_code", c.res.status);
        if (c.res.status >= 500) {
          span.setStatus({ code: SpanStatusCode.ERROR });
        }
      },
      {
        kind: SpanKind.SERVER,
        attributes: {
          "http.request.method": c.req.method,
          "http.route": route,
          "url.path": c.req.path,
        },
      },
    ),
  );
};

export default () => every(detectLocale, session);
