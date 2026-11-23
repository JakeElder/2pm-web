import { createEmailEventStream } from "../../../lib/email-events-stream";
import { withServerBoundary } from "../../../lib/failure";
import {
  ensureRequestSession,
  withSessionCookie,
} from "../../../lib/session-endpoint";
import { getRequestSession } from "../../../lib/session-request";

export const POST = (_req: Request) =>
  new Response("not found", { status: 404 });

// The session selects the send, so arbitrary ids are not an existence oracle.
export const GET = async (req: Request) => {
  let setCookie: string | undefined;
  const response = await withServerBoundary(
    "GET /api/email-events",
    req,
    async () => {
      const session = await ensureRequestSession(
        req,
        getRequestSession()?.locale,
      );
      setCookie = session.setCookie;
      const stream = createEmailEventStream(session.id, req.signal);
      if (!stream) {
        return new Response("too many streams", { status: 429 });
      }
      return new Response(stream, {
        headers: {
          "content-type": "text/event-stream",
          "cache-control": "no-cache",
        },
      });
    },
  );
  return withSessionCookie(response, setCookie);
};
