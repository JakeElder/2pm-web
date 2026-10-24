import { Type } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import { db } from "../../lib/db";
import { Verification } from "../../lib/verification";

const CreateEmail = Type.Object({
  email: Type.String({ pattern: "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$" }),
});

// 202: the producer enqueues rather than sending synchronously.
export const POST = async (req: Request) => {
  const body: unknown = await req.json().catch(() => null);
  if (!Value.Check(CreateEmail, body)) {
    return new Response("bad request", { status: 400 });
  }
  try {
    await Verification.requestCode(db, body.email);
  } catch {
    return new Response("send failed", { status: 502 });
  }
  return new Response(null, { status: 202 });
};
