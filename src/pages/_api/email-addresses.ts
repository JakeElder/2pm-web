import { Value } from "@sinclair/typebox/value";
import { parse } from "hono/utils/cookie";

import { CapProtection } from "../../lib/cap-protection";
import { appDb } from "../../lib/db";
import { EmailProtection } from "../../lib/email-protection";
import { withServerBoundary } from "../../lib/failure";
import { Logger } from "../../lib/log";
import { CreateEmail, CreateEmailRequest } from "../../lib/schemas";
import { Session } from "../../lib/session";
import { getRequestSession } from "../../lib/session-request";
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
      // _api handlers get a raw Request, not the hono context - reuse the
      // middleware-resolved session; direct calls re-resolve from the cookie
      // (reuse branch: one select, no cookie write)
      const { id: sessionId, locale } =
        getRequestSession() ??
        (await Session.ensure(
          appDb,
          parse(req.headers.get("cookie") ?? "")[Session.COOKIE],
        ));
      const { emailId } = await Verification.requestCode(
        appDb,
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
