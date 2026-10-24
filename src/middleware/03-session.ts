import type { MiddlewareHandler } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { config } from "../lib/config";
import { db } from "../lib/db";
import { Session, type SessionVariables } from "../lib/session";

const OPEN_PATHS = new Set(["/healthz"]);

// Set-Cookie only when the resolved id differs from the presented one -
// a live session round-trips with no cookie write.
const session: MiddlewareHandler<{ Variables: SessionVariables }> = async (
  c,
  next,
) => {
  if (OPEN_PATHS.has(c.req.path)) {
    return next();
  }
  const presented = getCookie(c, Session.COOKIE);
  const { id } = await Session.ensure(db, presented);
  if (id !== presented) {
    setCookie(c, Session.COOKIE, id, {
      httpOnly: true,
      sameSite: "Lax",
      secure: config.COOKIE_SECURE,
      path: "/",
      maxAge: Session.TTL_MS / 1000,
    });
  }
  c.set("sessionId", id);
  await next();
};

export default () => session;
