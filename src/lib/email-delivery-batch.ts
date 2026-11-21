import { sql } from "drizzle-orm";

import type { Db } from "./db";
import {
  EMAIL_STATES,
  type EmailState,
  STATE_RANK,
  TERMINAL,
} from "./db/schema";
import { EmailDelivery } from "./email-delivery";
import {
  emailEventKey,
  keyedStatusChannel,
  publishEmailEvent,
} from "./email-events-bus";
import { logFailure } from "./failure";
import { Logger } from "./log";

type QueuedEvent = {
  db: Db;
  id: string;
  state: EmailState;
  at: Date;
  tag: string;
  event: "sent" | "failed";
};

const queue: QueuedEvent[] = [];
let flushTimer: ReturnType<typeof setTimeout> | undefined;
const FLUSH_INTERVAL_MS = 250;

/** Ack-then-flush: the HTTP handler enqueues and returns immediately. The flusher
 * applies transitions in batches, keeping webhook round-trips off the critical path. */
export const enqueueEmailEvent = (
  db: Db,
  id: string,
  state: EmailState,
  at: Date,
  tag: string,
  event: "sent" | "failed",
): void => {
  queue.push({ db, id, state, at, tag, event });
  if (!flushTimer) {
    flushTimer = setTimeout(() => {
      flushTimer = undefined;
      void flushEmailEvents();
    }, FLUSH_INTERVAL_MS);
  }
};

const stateRankCase = (column: ReturnType<typeof sql.raw>) =>
  sql`CASE ${column} ${sql.join(
    EMAIL_STATES.map((name) => sql`WHEN ${name} THEN ${STATE_RANK[name]}`),
    sql` `,
  )} END`;

const applyIndividually = async (events: QueuedEvent[]): Promise<void> => {
  for (const event of events) {
    try {
      const result = await EmailDelivery.recordEvent(
        event.db,
        event.id,
        event.state,
        event.at,
      );
      if (result === "unknown") {
        Logger.event("email.delivery.rejected", {
          tag: event.tag,
          reason: "unknown_tag",
        });
      } else {
        Logger.event("email.delivery.received", {
          tag: event.tag,
          state: event.event,
          result,
        });
      }
    } catch (err) {
      logFailure(err);
    }
  }
};

export const flushEmailEvents = async (): Promise<void> => {
  if (queue.length === 0) {
    return;
  }
  const batch = queue.splice(0, queue.length);
  const byId = new Map<string, QueuedEvent[]>();
  for (const event of batch) {
    const events = byId.get(event.id) ?? [];
    events.push(event);
    byId.set(event.id, events);
  }
  const events: QueuedEvent[] = [];
  const repeated: QueuedEvent[] = [];
  for (const group of byId.values()) {
    if (group.length === 1) {
      events.push(group[0]);
    } else {
      repeated.push(...group);
    }
  }
  if (events.length > 0) {
    const terminalList = sql.join(
      [...TERMINAL].map((name) => sql`${name}`),
      sql`, `,
    );
    try {
      const result = await events[0].db.execute<{
        id: string;
        outcome: "applied" | "stale" | "unknown";
        sessionId: string | null;
      }>(sql`
        WITH input AS (
          SELECT * FROM unnest(
            ${sql.param(events.map((e) => e.id))}::text[],
            ${sql.param(events.map((e) => e.state))}::text[],
            ${sql.param(events.map((e) => e.at))}::timestamptz[]
          ) AS t(id, state, at)
        ), existing AS (
          SELECT i.id, emails.state FROM input i JOIN emails ON emails.id = i.id
        ), transition AS (
          UPDATE emails SET
            state = i.state,
            sent_to_producer_at = CASE WHEN i.state = 'sent'
              THEN i.at ELSE emails.sent_to_producer_at END,
            delivered_at = CASE WHEN i.state = 'delivered'
              THEN i.at ELSE emails.delivered_at END
          FROM input i
          JOIN email_addresses ea ON ea.id = emails.address_id
          WHERE emails.id = i.id
            AND ${stateRankCase(sql`emails.state`)} < ${stateRankCase(sql`i.state`)}
          RETURNING emails.id, ea.session_id AS session_id
        ), stale_acceptance AS (
          UPDATE emails SET sent_to_producer_at = i.at
          FROM input i
          WHERE emails.id = i.id
            AND i.state = 'sent'
            AND emails.id NOT IN (SELECT id FROM transition)
            AND emails.id IN (SELECT id FROM existing WHERE state IN (${terminalList}))
        )
        SELECT i.id,
          CASE
            WHEN t.id IS NOT NULL THEN 'applied'
            WHEN ex.id IS NOT NULL THEN 'stale'
            ELSE 'unknown'
          END AS outcome,
          t.session_id AS "sessionId"
        FROM input i
        LEFT JOIN transition t ON t.id = i.id
        LEFT JOIN existing ex ON ex.id = i.id
      `);
      const eventById = new Map(events.map((e) => [e.id, e] as const));
      for (const row of result.rows) {
        const event = eventById.get(row.id);
        if (!event) {
          continue;
        }
        if (row.outcome === "unknown") {
          Logger.event("email.delivery.rejected", {
            tag: event.tag,
            reason: "unknown_tag",
          });
          continue;
        }
        Logger.event("email.delivery.received", {
          tag: event.tag,
          state: event.event,
          result: row.outcome,
        });
        if (row.outcome === "applied" && row.sessionId) {
          try {
            await publishEmailEvent(
              keyedStatusChannel(emailEventKey(row.sessionId)),
              JSON.stringify({
                sessionKey: emailEventKey(row.sessionId),
                emailId: row.id,
                state: event.state,
              }),
            );
          } catch (err) {
            logFailure(err);
          }
        }
      }
    } catch {
      await applyIndividually(events);
    }
  }
  // Repeated ids retain sequential transition and publication ordering.
  await applyIndividually(repeated);
};
