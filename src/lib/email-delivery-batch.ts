import type { Db } from "./db";
import type { EmailState } from "./db/schema";
import { EmailDelivery } from "./email-delivery";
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

// Ack-then-flush: the HTTP handler enqueues and returns immediately;
// the flusher applies queued transitions in batches, then publishes.
// This removes the webhook round-trip from the critical path.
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

export const flushEmailEvents = async (): Promise<void> => {
  if (queue.length === 0) {
    return;
  }
  const batch = queue.splice(0, queue.length);
  for (const event of batch) {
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
