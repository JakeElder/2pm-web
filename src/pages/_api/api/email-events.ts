import { Value } from "@sinclair/typebox/value";
import { parse } from "hono/utils/cookie";
import { validate as isUuid } from "uuid";
import { config } from "../../../lib/config";
import { db, listen } from "../../../lib/db";
import { STATE_RANK, TERMINAL, type EmailState } from "../../../lib/db/schema";
import {
  EmailDelivery,
  EMAIL_STATUS_CHANNEL,
} from "../../../lib/email-delivery";
import { logFailure, withFailureBoundary } from "../../../lib/failure";
import { Logger } from "../../../lib/log";
import { EmailEvent } from "../../../lib/schemas";
import { Session } from "../../../lib/session";
import { tokenEquals } from "../../../lib/su";

// POST: the infra-mail-hooks contract. 204 for stale as well as applied -
// redelivery is expected and idempotent. 404 on a well-formed but unknown
// tag id lets the caller log a misroute.
export const POST = async (req: Request) => {
  if (
    !tokenEquals(
      `Bearer ${config.EMAIL_EVENTS_BEARER_AUTH_TOKEN}`,
      req.headers.get("authorization"),
    )
  ) {
    return new Response("unauthorized", { status: 401 });
  }
  return withFailureBoundary("email.delivery.receive", async () => {
    const body: unknown = await req.json().catch(() => null);
    if (!Value.Check(EmailEvent, body)) {
      return new Response("bad request", { status: 400 });
    }
    const at = new Date(body.at);
    // scopes may later contain ":" - the id is always the last segment
    const id = body.tag.slice(body.tag.lastIndexOf(":") + 1);
    if (Number.isNaN(at.getTime()) || !isUuid(id)) {
      return new Response("bad request", { status: 400 });
    }
    const result = await EmailDelivery.recordEvent(db, id, body.event, at);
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
};

// GET: session-scoped stream of one send's lifecycle. No id on the wire -
// the session decides which row, so an arbitrary id is never an existence
// oracle.
export const GET = async (req: Request) => {
  const presented = parse(req.headers.get("cookie") ?? "")[Session.COOKIE];
  const resolved = await withFailureBoundary("email.delivery.stream", () =>
    Session.ensure(db, presented),
  );
  if (resolved instanceof Response) return resolved;
  const { id: sessionId } = resolved;
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let last = -1;
      let closed = false;
      let tracked: string | null = null;
      let sub: { unlisten: () => Promise<void> } | null = null;
      let heartbeat: ReturnType<typeof setInterval> | null = null;
      const close = () => {
        if (closed) return;
        closed = true;
        if (heartbeat) clearInterval(heartbeat);
        controller.close();
        void sub?.unlisten();
      };
      const push = (state: EmailState) => {
        if (closed || STATE_RANK[state] <= last) return; // dedupe vs snapshot
        last = STATE_RANK[state];
        controller.enqueue(
          enc.encode(`data: ${JSON.stringify({ state })}\n\n`),
        );
        if (TERMINAL.has(state)) close();
      };
      // a throwing onnotify is an uncaught exception process-wide, so the
      // callback never throws: closed-guarded, parse-guarded
      const onNotify = (payload: string) => {
        try {
          const n = JSON.parse(payload) as {
            sessionId: string;
            emailId: string;
            state: EmailState;
          };
          if (n.sessionId === sessionId && n.emailId === tracked) {
            push(n.state);
          }
        } catch {
          // malformed payloads are dropped
        }
      };
      // LISTEN before the snapshot: NOTIFY only reaches live listeners, so
      // a transition landing mid-snapshot would otherwise be lost.
      sub = await listen(EMAIL_STATUS_CHANNEL, onNotify);
      // idle streams die silently behind proxies; the ping also bounds a
      // reconnect gap on the LISTEN connection
      heartbeat = setInterval(() => {
        if (!closed) controller.enqueue(enc.encode(": ping\n\n"));
      }, 25_000);
      req.signal.addEventListener("abort", close);
      let snap: Awaited<ReturnType<typeof EmailDelivery.latestForSession>>;
      try {
        snap = await EmailDelivery.latestForSession(db, sessionId);
      } catch (err) {
        logFailure(err);
        close();
        return;
      }
      // no send row yet: close rather than hold the connection open
      if (!snap) {
        close();
        return;
      }
      tracked = snap.id;
      push(snap.state);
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
