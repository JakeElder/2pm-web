import { createCounterEventStream } from "../../../lib/counter-stream";
import { withServerBoundary } from "../../../lib/failure";

export const GET = (req: Request) =>
  withServerBoundary("GET /api/counter", req, async () => {
    return new Response(createCounterEventStream(req.signal), {
      headers: {
        "content-type": "text/event-stream",
        "cache-control": "no-cache",
        connection: "keep-alive",
      },
    });
  });
