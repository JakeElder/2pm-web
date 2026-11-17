import { config } from "./lib/config";
import { handleInternalEmailEvent } from "./lib/email-events-http";
import { Logger } from "./lib/log";

// Waku's Hono adapter replaces global Response after preloads; Bun.serve
// requires the native constructor captured before that replacement.
const NativeResponse = globalThis.Response;

export const server = Bun.serve({
  hostname: "0.0.0.0",
  port: config.EMAIL_EVENTS_PORT,
  fetch: async (req) => {
    const response = await handleInternalEmailEvent(req);
    return new NativeResponse(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
  },
});

Logger.info({ port: server.port }, "email events listener");
