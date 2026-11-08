import { config } from "../../../lib/config";
import {
  beginStreamMetrics,
  type StreamMetrics,
} from "../../../lib/stream-metrics";

// Pass-through relay: pull() moves one upstream chunk per client pull, so
// client backpressure throttles the upstream read and audio never buffers
// beyond the pipe. Every terminal path ends the stream metrics exactly
// once (end() is idempotent).
const relay = (
  upstream: Response,
  m: StreamMetrics,
): ReadableStream<Uint8Array> => {
  const reader = upstream.body!.getReader();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      let chunk: Awaited<ReturnType<typeof reader.read>>;
      try {
        chunk = await reader.read();
      } catch (err) {
        m.end("upstream-error");
        controller.error(err);
        return;
      }
      if (chunk.done) {
        // close() throws on an already-canceled stream; a lost end race
        // means cancel() already finalized it.
        if (m.end("complete")) {
          controller.close();
        }
        return;
      }
      m.onBytes(chunk.value.byteLength);
      try {
        controller.enqueue(chunk.value);
      } catch {
        // the client canceled while this pull was in flight; cancel() ends
        // the stream and cancels upstream
      }
    },
    cancel(reason) {
      m.end("client-disconnect");
      return reader.cancel(reason);
    },
  });
};

export const GET = async (req: Request) => {
  const m = beginStreamMetrics();
  // The runtime aborts the request signal on client disconnect; ending on
  // abort also covers a client that gives up before the body starts.
  req.signal.addEventListener("abort", () => m.end("client-disconnect"), {
    once: true,
  });
  try {
    const upstream = await fetch(config.STREAM_URL, { signal: req.signal });
    if (!upstream.ok || !upstream.body) {
      m.end("upstream-error");
      return new Response("stream unavailable", { status: 502 });
    }

    return new Response(relay(upstream, m), {
      headers: {
        "content-type": upstream.headers.get("content-type") ?? "audio/mpeg",
        "cache-control": "no-store",
      },
    });
  } catch {
    // a client-disconnect end that already won leaves this a no-op
    m.end("upstream-error");
    return new Response("stream unavailable", { status: 502 });
  }
};
