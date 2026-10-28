import { Value } from "@sinclair/typebox/value";
import { parse } from "hono/utils/cookie";

import { Cap } from "../../lib/cap";
import { db } from "../../lib/db";
import { scheduleTimerConfirmation } from "../../lib/email-delivery";
import { EmailProtection } from "../../lib/email-protection";
import { withFailureBoundary } from "../../lib/failure";
import { Logger } from "../../lib/log";
import { runtimeConfig } from "../../lib/runtime-config";
import { CreateEmail, CreateEmailRequest } from "../../lib/schemas";
import { Session } from "../../lib/session";
import { Verification } from "../../lib/verification";

// 202: the producer enqueues rather than sending synchronously.
export const POST = async (req: Request) => {
  const body: unknown = await req.json().catch(() => null);
  if (!Value.Check(CreateEmail, body)) {
    return new Response("bad request", { status: 400 });
  }
  return withFailureBoundary("email-addresses.request-code", async (span) => {
    const capToken = Value.Check(CreateEmailRequest, body)
      ? body.capToken
      : undefined;
    if (!(await Cap.verify(capToken, "email-addresses.request-code"))) {
      Logger.event("email.submission.rejected", { reason: "cap_invalid" });
      return new Response("cap verification failed", { status: 400 });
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
    const { emailId } = await Verification.requestCode(
      db,
      sessionId,
      body.email,
    );
    span.setAttribute("email.id", emailId);
    Logger.event("email.submission.accepted", { emailId });
    if (runtimeConfig.get("delivery-confirmation") === "timer") {
      scheduleTimerConfirmation(db, emailId);
    }
    return new Response(null, { status: 202 });
  });
};
