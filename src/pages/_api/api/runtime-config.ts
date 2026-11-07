import { withServerBoundary } from "../../../lib/failure";
import { runtimeConfig } from "../../../lib/runtime-config";
import { runtimeConfigKeys } from "../../../lib/runtime-config-keys";

const keys = Object.keys(
  runtimeConfigKeys,
) as (keyof typeof runtimeConfigKeys)[];

export const GET = (req: Request) =>
  withServerBoundary("GET /api/runtime-config", req, async () => {
    const enc = new TextEncoder();
    let closeStream: (() => void) | undefined;
    const stream = new ReadableStream({
      start(controller) {
        let closed = false;
        let initializing = true;
        let heartbeat: ReturnType<typeof setInterval> | undefined;
        const watchers: { unwatch: () => Promise<void> }[] = [];

        const close = () => {
          if (closed) {
            return;
          }
          closed = true;
          if (heartbeat) {
            clearInterval(heartbeat);
          }
          for (const watcher of watchers) {
            void watcher.unwatch();
          }
          req.signal.removeEventListener("abort", close);
          try {
            controller.close();
          } catch {}
        };
        closeStream = close;

        const send = (chunk: string) => {
          if (closed) {
            return;
          }
          try {
            controller.enqueue(enc.encode(chunk));
          } catch {
            close();
          }
        };

        watchers.push(
          ...keys.map((key) =>
            runtimeConfig.watch(key, () => {
              if (!initializing) {
                send(`data: ${JSON.stringify(runtimeConfig.get())}\n\n`);
              }
            }),
          ),
        );
        send(`data: ${JSON.stringify(runtimeConfig.get())}\n\n`);
        initializing = false;
        heartbeat = setInterval(() => send(": ping\n\n"), 25_000);
        req.signal.addEventListener("abort", close, { once: true });
      },
      cancel() {
        closeStream?.();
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
