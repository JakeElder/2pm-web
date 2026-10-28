import { runtimeConfig } from "../../../lib/runtime-config";

export const GET = (req: Request) => {
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      const watcher = runtimeConfig.watch("maintenance-mode", ({ value }) => {
        if (closed) return;
        controller.enqueue(
          enc.encode(
            `data: ${JSON.stringify({ "maintenance-mode": value })}\n\n`,
          ),
        );
      });
      const heartbeat = setInterval(() => {
        if (!closed) controller.enqueue(enc.encode(": ping\n\n"));
      }, 25_000);
      const close = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        void watcher.unwatch();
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
};
