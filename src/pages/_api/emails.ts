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

// 202: the producer enqueues rather than sending synchronously.
export const POST = async (req: Request) => {
  const body: unknown = await req.json().catch(() => null);
  if (!Value.Check(CreateEmail, body)) {
    return new Response("bad request", { status: 400 });
  }
  // _api handlers get a raw Request, not the hono context - re-resolve
  // the session from the cookie (reuse branch: one select, no cookie write)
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
      // inside the span so the line carries the trace context
      return failureResponse(err);
    } finally {
      span.end();
    }
  });
};
