import { Value } from "@sinclair/typebox/value";
import { validate as isUuid } from "uuid";

import { config } from "./config";
import { appDb } from "./db";
import { enqueueEmailEvent } from "./email-delivery-batch";
import { withServerBoundary } from "./failure";
import { Logger } from "./log";
import { EmailEvent } from "./schemas";
import { tokenEquals } from "./su";

/** Authenticates and enqueues one delivery event, returning 204 immediately.
 * Batched application avoids making the relay wait for PostgreSQL and Valkey. */
export const receiveEmailEvent = async (req: Request) =>
  withServerBoundary(
    "POST /api/email-events",
    req,
    async () => {
      if (
        !tokenEquals(
          `Bearer ${config.EMAIL_EVENTS_BEARER_AUTH_TOKEN}`,
          req.headers.get("authorization"),
        )
      ) {
        return new Response("unauthorized", { status: 401 });
      }
      const body: unknown = await req.json().catch(() => null);
      if (!Value.Check(EmailEvent, body)) {
        return new Response("bad request", { status: 400 });
      }
      const at = new Date(body.at);
      // Future kinds may contain ":"; the send id is always the last segment.
      const id = body.tag.slice(body.tag.lastIndexOf(":") + 1);
      if (Number.isNaN(at.getTime()) || !isUuid(id)) {
        return new Response("bad request", { status: 400 });
      }
      const state = body.event === "sent" ? "delivered" : "failed";
      enqueueEmailEvent(appDb, id, state, at, body.tag, body.event);
      return new Response(null, { status: 204 });
    },
    { ownsSamplingRoot: false },
  );

/** Restricts the internal listener to the exact webhook method and path. */
export const handleInternalEmailEvent = async (
  req: Request,
): Promise<Response> => {
  const { pathname } = new URL(req.url);
  if (req.method !== "POST" || pathname !== "/api/email-events") {
    return new Response("not found", { status: 404 });
  }
  return receiveEmailEvent(req);
};
