import { Value } from "@sinclair/typebox/value";
import { parse } from "hono/utils/cookie";

import { db } from "../../../lib/db";
import { EmailProtection } from "../../../lib/email-protection";
import { withFailureBoundary } from "../../../lib/failure";
import { VerifyEmail } from "../../../lib/schemas";
import { Session } from "../../../lib/session";
import { Verification } from "../../../lib/verification";

export const POST = async (req: Request) => {
  const body: unknown = await req.json().catch(() => null);
  if (!Value.Check(VerifyEmail, body)) {
    return new Response("bad request", { status: 400 });
  }
  return withFailureBoundary("email-addresses.verify-code", async () => {
    const protectedResponse = await EmailProtection.checkVerification(req);
    if (protectedResponse) {
      return protectedResponse;
    }
    const presented = parse(req.headers.get("cookie") ?? "")[Session.COOKIE];
    const { id: sessionId } = await Session.ensure(db, presented);
    const state = await Verification.checkCode(db, sessionId, body.code);
    return Response.json({ state });
  });
};
