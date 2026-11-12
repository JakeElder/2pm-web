import { kv, type KvKey } from "./kv";

const HEARTBEAT_MS = 25_000;

/**
 * Stream one kv value as {"value": ...} frames; undefined values are
 * suppressed so absent keys emit nothing until defined.
 */
export const createKvValueEventStream = (
  key: KvKey,
  signal: AbortSignal,
): ReadableStream => {
  let closeStream: (() => void) | undefined;
  return new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      let closed = false;
      let unsubscribe: (() => void) | undefined;
      let heartbeat: ReturnType<typeof setInterval> | undefined;

      const send = (chunk: string) => {
        if (closed) {
          return;
        }
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          close();
        }
      };
      const close = () => {
        if (closed) {
          return;
        }
        closed = true;
        if (heartbeat) {
          clearInterval(heartbeat);
        }
        unsubscribe?.();
        signal.removeEventListener("abort", close);
        try {
          controller.close();
        } catch {}
      };
      closeStream = close;

      const handle = kv.watch(key, ({ value }) => {
        if (value !== undefined) {
          send(`data: ${JSON.stringify({ value })}\n\n`);
        }
      });
      unsubscribe = () => void handle.unwatch();
      heartbeat = setInterval(() => send(": ping\n\n"), HEARTBEAT_MS);
      signal.addEventListener("abort", close, { once: true });
    },
    cancel() {
      closeStream?.();
    },
  });
};
