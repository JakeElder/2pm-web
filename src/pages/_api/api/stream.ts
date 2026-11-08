import { config } from "../../../lib/config";
import {
  beginStreamMetrics,
  type StreamMetrics,
} from "../../../lib/stream-metrics";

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
        if (m.end("complete")) {
          controller.close();
        }
        return;
      }
      m.onBytes(chunk.value.byteLength);
      try {
        controller.enqueue(chunk.value);
      } catch {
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
    m.end("upstream-error");
    return new Response("stream unavailable", { status: 502 });
  }
};
