import { Value } from "@sinclair/typebox/value";
import { validate as isUuid } from "uuid";

import { config } from "./config";
import { appDb } from "./db";
import { EmailDelivery } from "./email-delivery";
import { withServerBoundary } from "./failure";
import { Logger } from "./log";
import { EmailEvent } from "./schemas";
import { tokenEquals } from "./su";

export const receiveEmailEvent = async (req: Request) =>
  withServerBoundary("POST /api/email-events", req, async () => {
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
    const id = body.tag.slice(body.tag.lastIndexOf(":") + 1);
    if (Number.isNaN(at.getTime()) || !isUuid(id)) {
      return new Response("bad request", { status: 400 });
    }
    const state = body.event === "sent" ? "delivered" : "failed";
    const result = await EmailDelivery.recordEvent(appDb, id, state, at);
    if (result === "unknown") {
      Logger.event("email.delivery.rejected", {
        tag: body.tag,
        reason: "unknown_tag",
      });
      return new Response("unknown tag", { status: 404 });
    }
    Logger.event("email.delivery.received", {
      tag: body.tag,
      state: body.event,
      result,
    });
    return new Response(null, { status: 204 });
  });

export const handleInternalEmailEvent = async (
  req: Request,
): Promise<Response> => {
  const { pathname } = new URL(req.url);
  if (req.method !== "POST" || pathname !== "/api/email-events") {
    return new Response("not found", { status: 404 });
  }
  return receiveEmailEvent(req);
};
