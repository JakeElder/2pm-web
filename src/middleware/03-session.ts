import {
  context,
  propagation,
  SpanKind,
  SpanStatusCode,
} from "@opentelemetry/api";
import type { MiddlewareHandler } from "hono";
import { every } from "hono/combine";
import { generateCookie, getCookie } from "hono/cookie";
import type { LanguageVariables } from "hono/language";

import { config } from "../lib/config";
import { Counter } from "../lib/counter";
import { db } from "../lib/db";
import { withE2EBaggage } from "../lib/e2e-baggage";
import { withFailureBoundary } from "../lib/failure";
import { detectLocale } from "../lib/i18n/detector";
import type { Locale } from "../lib/i18n/messages";
import { withOperationSpan } from "../lib/otel";
import { Session, type SessionVariables } from "../lib/session";
import { runWithSessionId } from "../lib/session-request";

const OPEN_PATHS = new Set([
  "/healthz",
  "/statusz",
  "/api/counter",
  "/api/email-events",
  "/api/runtime-config",
  "/api/rx-claims",
  "/api/stream",
]);

const ROUTES = new Set([
  "/",
  "/email-addresses",
  "/email-addresses/verify",
  "/claim",
]);

const session: MiddlewareHandler<{
  Variables: SessionVariables & LanguageVariables;
}> = async (c, next) => {
  if (OPEN_PATHS.has(c.req.path)) {
    return next();
  }
  const presented = getCookie(c, Session.COOKIE);
  const route = ROUTES.has(c.req.path) ? c.req.path : "unmatched";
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
        const { id } = await Session.ensure(
          db,
          presented,
          c.get("language") as Locale,
        );
        c.set("sessionId", id);
        if (c.req.method === "GET" && c.req.path === "/") {
          await withOperationSpan("counter.increment", () =>
            Counter.increment(db),
          );
        }
        await runWithSessionId(id, next);
        span.setAttribute("http.response.status_code", c.res.status);
        if (c.res.status >= 500) {
          span.setStatus({ code: SpanStatusCode.ERROR });
        }
        if (id !== presented) {
          const headers = new Headers(c.res.headers);
          headers.append(
            "set-cookie",
            generateCookie(Session.COOKIE, id, {
              httpOnly: true,
              sameSite: "Lax",
              secure: config.COOKIE_SECURE,
              path: "/",
              maxAge: Session.TTL_MS / 1000,
            }),
          );
          c.res = new Response(c.res.body, {
            status: c.res.status,
            statusText: c.res.statusText,
            headers,
          });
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
