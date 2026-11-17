import { withServerBoundary } from "../../../lib/failure";
import {
  liveStreamNodes,
  onStreamFleetChange,
  streamFleetReady,
} from "../../../lib/stream-fleet";

/** SSE of the fleet-wide audience, summed across every live relay including full ones. */
export const GET = (req: Request) =>
  withServerBoundary("GET /api/stream-connections", req, async () => {
    const encoder = new TextEncoder();
    let unsubscribe: (() => void) | undefined;
    let closed = false;
    const stream = new ReadableStream({
      async start(controller) {
        const emit = () => {
          if (closed) {
            return;
          }
          const sum = liveStreamNodes().reduce(
            (total, node) => total + node.audience,
            0,
          );
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ value: sum })}\n\n`),
          );
        };
        const onAbort = () => cleanup();
        const cleanup = () => {
          if (closed) {
            return;
          }
          closed = true;
          req.signal.removeEventListener("abort", onAbort);
          unsubscribe?.();
          try {
            controller.close();
          } catch {}
        };
        req.signal.addEventListener("abort", onAbort, { once: true });
        if (req.signal.aborted) {
          cleanup();
          return;
        }
        await streamFleetReady();
        if (closed || req.signal.aborted) {
          cleanup();
          return;
        }
        unsubscribe = onStreamFleetChange(emit);
        emit();
      },
      cancel() {
        closed = true;
        unsubscribe?.();
      },
    });
    return new Response(stream, {
      headers: {
        "content-type": "text/event-stream",
        "cache-control": "no-cache",
      },
    });
  });
