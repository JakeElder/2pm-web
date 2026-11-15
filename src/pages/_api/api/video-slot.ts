import { withServerBoundary } from "../../../lib/failure";
import { selectVideoHost, videoFleetReady } from "../../../lib/video-fleet";

/** Returns a healthy video relay origin without proxying the stream. */
export const GET = (req: Request) =>
  withServerBoundary("GET /api/video-slot", req, async () => {
    await videoFleetReady();
    const host = selectVideoHost();
    if (!host) {
      return new Response("video streams at capacity", { status: 503 });
    }
    return Response.json(
      { url: host },
      { headers: { "cache-control": "no-store" } },
    );
  });
