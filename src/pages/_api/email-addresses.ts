import { Value } from "@sinclair/typebox/value";

import { CapProtection } from "../../lib/cap-protection";
import { appDb } from "../../lib/db";
import { EmailProtection } from "../../lib/email-protection";
import { withServerBoundary } from "../../lib/failure";
import { Logger } from "../../lib/log";
import { CreateEmail, CreateEmailRequest } from "../../lib/schemas";
import {
  ensureRequestSession,
  withSessionCookie,
} from "../../lib/session-endpoint";
import { getRequestSession } from "../../lib/session-request";
import { Verification } from "../../lib/verification";

// 202: the producer enqueues rather than sending synchronously.
export const POST = async (req: Request) => {
  const body: unknown = await req.json().catch(() => null);
  if (!Value.Check(CreateEmail, body)) {
    return new Response("bad request", { status: 400 });
  }
  let setCookie: string | undefined;
  const response = await withServerBoundary(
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
      const session = await ensureRequestSession(
        req,
        getRequestSession()?.locale,
      );
      setCookie = session.setCookie;
      const { id: sessionId, locale } = session;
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
  return withSessionCookie(response, setCookie);
};
