import { Value } from "@sinclair/typebox/value";

import { appDb } from "../../../lib/db";
import { withServerBoundary } from "../../../lib/failure";
import { VerifyEmail } from "../../../lib/schemas";
import {
  ensureRequestSession,
  withSessionCookie,
} from "../../../lib/session-endpoint";
import { getRequestSession } from "../../../lib/session-request";
import { Verification } from "../../../lib/verification";

export const POST = async (req: Request) => {
  const body: unknown = await req.json().catch(() => null);
  if (!Value.Check(VerifyEmail, body)) {
    return new Response("bad request", { status: 400 });
  }
  let setCookie: string | undefined;
  const response = await withServerBoundary(
    "email-addresses.verify-code",
    req,
    async () => {
      const session = await ensureRequestSession(
        req,
        getRequestSession()?.locale,
      );
      setCookie = session.setCookie;
      const state = await Verification.checkCode(
        appDb,
        session.id,
        body.code,
      );
      return Response.json({ state });
    },
  );
  return withSessionCookie(response, setCookie);
};
