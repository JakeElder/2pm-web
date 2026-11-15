import { withServerBoundary } from "../../../lib/failure";
import {
  healthyStreamNodes,
  onStreamFleetChange,
  streamFleetReady,
} from "../../../lib/stream-fleet";

/**
 * SSE of the fleet-wide connected count: the sum over heartbeated relays,
 * re-emitted on every fleet map change.
 */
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
          const sum = healthyStreamNodes().reduce(
            (total, node) => total + node.connections,
            0,
          );
          controller.enqueue(encoder.encode(`data: ${sum}\n\n`));
        };
        await streamFleetReady();
        emit();
        unsubscribe = onStreamFleetChange(emit);
        req.signal.addEventListener("abort", () => {
          closed = true;
          unsubscribe?.();
          try {
            controller.close();
          } catch {
            // already closed
          }
        });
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
