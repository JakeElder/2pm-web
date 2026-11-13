import { Value } from "@sinclair/typebox/value";

import { appDb } from "../../../lib/db";
import { withServerBoundary } from "../../../lib/failure";
import { Hearts } from "../../../lib/hearts";
import { RateLimitProtection } from "../../../lib/rate-limit-protection";
import { HeartRequest } from "../../../lib/schemas";
import {
  ensureRequestSession,
  withSessionCookie,
} from "../../../lib/session-endpoint";
import { getRequestSession } from "../../../lib/session-request";

// Cross-site posts are rejected outright; headerless non-browser clients
// are bounded by the rate limit and the one-heart-per-session marker.
const crossSite = (req: Request): boolean => {
  const site = req.headers.get("sec-fetch-site");
  if (site !== null) {
    return site !== "same-origin";
  }
  const origin = req.headers.get("origin");
  return origin !== null && origin !== new URL(req.url).origin;
};

export const POST = async (req: Request): Promise<Response> => {
  if (crossSite(req)) {
    return new Response("cross-site request rejected", { status: 403 });
  }
  const body: unknown = await req.json().catch(() => null);
  if (!Value.Check(HeartRequest, body)) {
    return new Response("bad request", { status: 400 });
  }
  let setCookie: string | undefined;
  const response = await withServerBoundary(
    "hearts.click",
    req,
    async (span) => {
      const denied = await RateLimitProtection.check(req, "hearts.click");
      if (denied) {
        return denied;
      }
      const session = await ensureRequestSession(
        req,
        getRequestSession()?.locale,
      );
      setCookie = session.setCookie;
      const state = await Hearts.set(appDb, session.id, body.give);
      span.setAttribute("hearts.total", state.total);
      span.setAttribute("hearts.hearted", state.hearted);
      return Response.json(state);
    },
  );
  return withSessionCookie(response, setCookie);
};
