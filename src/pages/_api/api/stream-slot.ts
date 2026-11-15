import { selectStreamHost, streamFleetReady } from "../../../lib/stream-fleet";
import { withServerBoundary } from "../../../lib/failure";

export const GET = (req: Request) =>
  withServerBoundary("GET /api/stream-slot", req, async () => {
    await streamFleetReady();
    const host = selectStreamHost();
    if (!host) {
      return new Response("streams at capacity", { status: 503 });
    }
    return Response.json(
      { url: host },
      { headers: { "cache-control": "no-store" } },
    );
  });
