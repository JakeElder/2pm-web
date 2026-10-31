import { config } from "../../../lib/config";

export const GET = async (req: Request) => {
  try {
    const upstream = await fetch(config.STREAM_URL, { signal: req.signal });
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
