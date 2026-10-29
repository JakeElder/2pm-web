import { withServerBoundary } from "../../../lib/failure";
import { runtimeConfig } from "../../../lib/runtime-config";
import { runtimeConfigKeys } from "../../../lib/runtime-config-keys";

const keys = Object.keys(
  runtimeConfigKeys,
) as (keyof typeof runtimeConfigKeys)[];

export const GET = (req: Request) =>
  withServerBoundary("GET /api/runtime-config", req, async () => {
    const enc = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        let closed = false;
        let initializing = true;
        const send = () => {
          if (closed) {
            return;
          }
          controller.enqueue(
            enc.encode(`data: ${JSON.stringify(runtimeConfig.get())}\n\n`),
          );
        };
        const watchers = keys.map((key) =>
          runtimeConfig.watch(key, () => {
            if (!initializing) {
              send();
            }
          }),
        );
        send();
        initializing = false;
        const heartbeat = setInterval(() => {
          if (!closed) {
            controller.enqueue(enc.encode(": ping\n\n"));
          }
        }, 25_000);
        const close = () => {
          if (closed) {
            return;
          }
          closed = true;
          clearInterval(heartbeat);
          for (const watcher of watchers) {
            void watcher.unwatch();
          }
          controller.close();
        };
        req.signal.addEventListener("abort", close, { once: true });
      },
    });

    return new Response(stream, {
      headers: {
        "content-type": "text/event-stream",
        "cache-control": "no-cache",
        connection: "keep-alive",
      },
    });
  });
