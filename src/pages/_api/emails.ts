import { SpanStatusCode } from "@opentelemetry/api";
import { Value } from "@sinclair/typebox/value";
import { parse } from "hono/utils/cookie";
import { db } from "../../lib/db";
import { CreateEmail } from "../../lib/schemas";
import { AppError } from "../../lib/errors";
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
  try {
    await tracer.startActiveSpan("emails.request-code", async (span) => {
      try {
        const { emailId } = await Verification.requestCode(
          db,
          sessionId,
          body.email,
        );
        span.setAttribute("email.id", emailId);
        Logger.info({ emailId }, "email submitted", "email.submitted");
      } catch (err) {
        span.recordException(err as Error);
        span.setStatus({ code: SpanStatusCode.ERROR });
        Logger.error(
          {
            err: String(err),
            ...(err instanceof AppError ? err.context : {}),
          },
          "email submission failed",
          "email.submission-failed",
        );
        throw err;
      } finally {
        span.end();
      }
    });
  } catch {
    return new Response("send failed", { status: 502 });
  }
  return new Response(null, { status: 202 });
};
