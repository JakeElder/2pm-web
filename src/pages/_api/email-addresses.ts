import { Value } from "@sinclair/typebox/value";
import { parse } from "hono/utils/cookie";

import { CapProtection } from "../../lib/cap-protection";
import { db } from "../../lib/db";
import { EmailProtection } from "../../lib/email-protection";
import { withServerBoundary } from "../../lib/failure";
import { Logger } from "../../lib/log";
import { CreateEmail, CreateEmailRequest } from "../../lib/schemas";
import { Session } from "../../lib/session";
import { Verification } from "../../lib/verification";

// 202: the producer enqueues rather than sending synchronously.
export const POST = async (req: Request) => {
  const body: unknown = await req.json().catch(() => null);
  if (!Value.Check(CreateEmail, body)) {
    return new Response("bad request", { status: 400 });
  }
  return withServerBoundary(
    "email-addresses.request-code",
    req,
    async (span) => {
      const capToken = Value.Check(CreateEmailRequest, body)
        ? body.capToken
        : undefined;
      const capResponse = await CapProtection.check(
        capToken,
        "email-addresses.request-code",
      );
      if (capResponse) {
        return capResponse;
      }
      const protectedResponse = await EmailProtection.checkSubmission(
        req,
        body.email,
      );
      if (protectedResponse) {
        return protectedResponse;
      }
      // _api handlers get a raw Request, not the hono context - re-resolve
      // the session from the cookie (reuse branch: one select, no cookie write)
      const presented = parse(req.headers.get("cookie") ?? "")[Session.COOKIE];
      const { id: sessionId } = await Session.ensure(db, presented);
      const locale = await Session.getLocale(db, sessionId);
      const { emailId } = await Verification.requestCode(
        db,
        sessionId,
        body.email,
        locale,
      );
      span.setAttribute("email.id", emailId);
      Logger.event("email.submission.accepted", { emailId });
      return new Response(null, { status: 202 });
    },
  );
};
