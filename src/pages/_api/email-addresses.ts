import { Value } from "@sinclair/typebox/value";

import { CapProtection } from "../../lib/cap-protection";
import { config } from "../../lib/config";
import { appDb } from "../../lib/db";
import { withServerBoundary } from "../../lib/failure";
import { Logger } from "../../lib/log";
import { RateLimitProtection } from "../../lib/rate-limit-protection";
import { CreateEmail, CreateEmailRequest } from "../../lib/schemas";
import {
  ensureRequestSession,
  withSessionCookie,
} from "../../lib/session-endpoint";
import { getRequestSession } from "../../lib/session-request";
import { ResendCooldownError, Verification } from "../../lib/verification";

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
      const protectedResponse = await RateLimitProtection.check(
        req,
        "email-addresses.request-code",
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
      try {
        const { emailId } = await Verification.requestCode(
          appDb,
          sessionId,
          body.email,
          locale,
        );
        span.setAttribute("email.id", emailId);
        Logger.event("email.submission.accepted", { emailId });
        return Response.json(
          {
            resendInSeconds: Math.ceil(config.EMAIL_RESEND_COOLDOWN_MS / 1000),
          },
          // Accepted means queued; delivery continues through the event stream.
          { status: 202 },
        );
      } catch (error) {
        if (error instanceof ResendCooldownError) {
          return new Response("resend cooldown active", {
            status: 429,
            headers: {
              "Retry-After": String(error.retryAfterSeconds),
            },
          });
        }
        throw error;
      }
    },
  );
  return withSessionCookie(response, setCookie);
};
