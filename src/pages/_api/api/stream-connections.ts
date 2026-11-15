import { withServerBoundary } from "../../../lib/failure";
import { kvEnabled, kvReady } from "../../../lib/kv";
import { createKvValueEventStream } from "../../../lib/kv-sse-stream";

export const GET = (req: Request) =>
  withServerBoundary("GET /api/stream-connections", req, async () => {
    // 503 until hydrated; the browser EventSource reconnects on its own.
    if (!kvEnabled() || !kvReady()) {
      return new Response("stream connections unavailable", { status: 503 });
    }
    return new Response(
      createKvValueEventStream("connections:stream-relay-1", req.signal),
      {
        headers: {
          "content-type": "text/event-stream",
          "cache-control": "no-cache",
        },
      },
    );
  });
