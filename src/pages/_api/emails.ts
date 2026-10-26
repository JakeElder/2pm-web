import { SpanStatusCode } from "@opentelemetry/api";
import { Value } from "@sinclair/typebox/value";
import { parse } from "hono/utils/cookie";
import { db } from "../../lib/db";
import { failureResponse } from "../../lib/failure";
import { CreateEmail } from "../../lib/schemas";
import { Logger } from "../../lib/log";
import { Session } from "../../lib/session";
import { tracer } from "../../lib/otel";
import { Verification } from "../../lib/verification";

export const POST = async (req: Request) => {
  const body: unknown = await req.json().catch(() => null);
  if (!Value.Check(CreateEmail, body)) {
    return new Response("bad request", { status: 400 });
  }
  const presented = parse(req.headers.get("cookie") ?? "")[Session.COOKIE];
  const { id: sessionId } = await Session.ensure(db, presented);
  return tracer.startActiveSpan("emails.request-code", async (span) => {
    try {
      const { emailId } = await Verification.requestCode(
        db,
        sessionId,
        body.email,
      );
      span.setAttribute("email.id", emailId);
      Logger.event("email.submission.accepted", { emailId });
      return new Response(null, { status: 202 });
    } catch (err) {
      span.recordException(err as Error);
      span.setStatus({ code: SpanStatusCode.ERROR });
      return failureResponse(err);
    } finally {
      span.end();
    }
  });
};
