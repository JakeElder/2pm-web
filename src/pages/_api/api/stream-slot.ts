import { withServerBoundary } from "../../../lib/failure";
import { selectStreamHost, streamFleetReady } from "../../../lib/stream-fleet";

/**
 * Cap-gated stream admission: returns the least-loaded healthy relay's
 * base URL, or 503 when the fleet has no capacity. The stream itself is
 * always client-direct to the returned host; this endpoint never proxies.
 */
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
