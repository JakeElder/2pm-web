import { CapProtection } from "../../../lib/cap-protection";
import { withServerBoundary } from "../../../lib/failure";
import { CAP_TOKEN_MAX_LENGTH } from "../../../lib/schemas";
import { selectStreamHost, streamFleetReady } from "../../../lib/stream-fleet";

/**
 * Cap-gated stream admission: returns the least-loaded healthy relay's
 * base URL, or 503 when the fleet has no capacity. The stream itself is
 * always client-direct to the returned host; this endpoint never proxies.
 */
export const GET = (req: Request) =>
  withServerBoundary("GET /api/stream-slot", req, async () => {
    const capToken = req.headers.get("x-cap-token");
    if (capToken && capToken.length > CAP_TOKEN_MAX_LENGTH) {
      return new Response("bad request", { status: 400 });
    }
    const capResponse = await CapProtection.check(capToken, "api.stream-slot");
    if (capResponse) {
      return capResponse;
    }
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
