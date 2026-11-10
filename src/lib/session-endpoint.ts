import { generateCookie } from "hono/cookie";
import { parse } from "hono/utils/cookie";

import { config } from "./config";
import { appDb } from "./db";
import type { Locale } from "./i18n/messages";
import { Session } from "./session";

export const ensureRequestSession = async (
  req: Request,
  initialLocale?: Locale,
) => {
  const presented = parse(req.headers.get("cookie") ?? "")[Session.COOKIE];
  const session = await Session.ensure(appDb, presented, initialLocale);
  const setCookie =
    session.id === presented
      ? undefined
      : generateCookie(Session.COOKIE, session.id, {
          httpOnly: true,
          sameSite: "Lax",
          secure: config.COOKIE_SECURE,
          path: "/",
          maxAge: Session.TTL_MS / 1000,
        });
  return { ...session, setCookie };
};

export const withSessionCookie = (
  response: Response,
  setCookie: string | undefined,
): Response => {
  if (setCookie) {
    response.headers.append("set-cookie", setCookie);
  }
  return response;
};
