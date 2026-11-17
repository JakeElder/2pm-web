import { CapProtection } from "../../../lib/cap-protection";
import { withServerBoundary } from "../../../lib/failure";
import { CAP_TOKEN_MAX_LENGTH } from "../../../lib/schemas";
import { selectStreamHost, streamFleetReady } from "../../../lib/stream-fleet";

/** Cap-gated admission returns the least-loaded healthy relay origin, or 503 at
 * capacity. Clients connect directly; this endpoint never proxies the stream. */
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
