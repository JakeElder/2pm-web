import { Value } from "@sinclair/typebox/value";
import { db } from "../../lib/db";
import { CreateEmail } from "../../lib/schemas";
import { AppError } from "../../lib/errors";
import { Logger } from "../../lib/log";
import { Verification } from "../../lib/verification";

// 202: the producer enqueues rather than sending synchronously.
export const POST = async (req: Request) => {
  const body: unknown = await req.json().catch(() => null);
  if (!Value.Check(CreateEmail, body)) {
    return new Response("bad request", { status: 400 });
  }
  try {
    await Verification.requestCode(db, body.email);
  } catch (err) {
    Logger.warn(
      {
        err: String(err),
        ...(err instanceof AppError ? err.context : {}),
      },
      "requestCode failed",
    );
    return new Response("send failed", { status: 502 });
  }
  return new Response(null, { status: 202 });
};
