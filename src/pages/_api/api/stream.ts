const STREAM_URL =
  "http://infra-stream-relay-svc.infra-stream-relay.stage-ops.k3s:8080/stream";

export const GET = async (req: Request) => {
  try {
    const upstream = await fetch(STREAM_URL, { signal: req.signal });
    if (!upstream.ok || !upstream.body) {
      return new Response("stream unavailable", { status: 502 });
    }

    return new Response(upstream.body, {
      headers: {
        "content-type": upstream.headers.get("content-type") ?? "audio/mpeg",
        "cache-control": "no-store",
      },
    });
  } catch {
    return new Response("stream unavailable", { status: 502 });
  }
};
