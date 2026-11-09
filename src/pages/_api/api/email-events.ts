import { parse } from "hono/utils/cookie";

import { appDb } from "../../../lib/db";
import { createEmailEventStream } from "../../../lib/email-events-stream";
import { withServerBoundary } from "../../../lib/failure";
import { Session } from "../../../lib/session";

export const POST = (_req: Request) =>
  new Response("not found", { status: 404 });

// The session selects the send, so arbitrary ids are not an existence oracle.
export const GET = async (req: Request) =>
  withServerBoundary("GET /api/email-events", req, async () => {
    const presented = parse(req.headers.get("cookie") ?? "")[Session.COOKIE];
    const { id: sessionId } = await Session.ensure(appDb, presented);
    const stream = createEmailEventStream(sessionId, req.signal);
    if (!stream) {
      return new Response("too many streams", { status: 429 });
    }
    return new Response(stream, {
      headers: {
        "content-type": "text/event-stream",
        "cache-control": "no-cache",
      },
    });
  });
