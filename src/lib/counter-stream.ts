import { config } from "./config";
import { Counter } from "./counter";
import { appDb } from "./db";

type Listener = (value: number) => void;

let lastValue = -1;
let timer: ReturnType<typeof setInterval> | undefined;
let inFlight = false;
const listeners = new Set<Listener>();

const notify = (value: number) => {
  for (const listener of listeners) {
    listener(value);
  }
};

const poll = async () => {
  if (inFlight) {
    return;
  }
  inFlight = true;
  try {
    const value = await Counter.get(appDb);
    if (value !== lastValue) {
      lastValue = value;
      notify(value);
    }
  } catch {
    // a transient read fails silently; the next poll retries
  } finally {
    inFlight = false;
  }
};

const start = () => {
  if (timer) {
    return;
  }
  timer = setInterval(() => void poll(), config.COUNTER_POLL_INTERVAL);
  void poll();
};

const stop = () => {
  if (!timer) {
    return;
  }
  clearInterval(timer);
  timer = undefined;
};

const subscribe = (listener: Listener): (() => void) => {
  listeners.add(listener);
  start();
  if (lastValue >= 0) {
    listener(lastValue);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      stop();
    }
  };
};

// Test hook: clears shared poller state between isolated tests.
export const resetCounterPoll = () => {
  stop();
  lastValue = -1;
  inFlight = false;
};

export const createCounterEventStream = (
  signal: AbortSignal,
): ReadableStream => {
  let closeStream: (() => void) | undefined;
  return new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      let closed = false;
      let unsubscribe: (() => void) | undefined;

      const send = (chunk: string) => {
        if (closed) {
          return;
        }
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          close();
        }
      };
      const close = () => {
        if (closed) {
          return;
        }
        closed = true;
        unsubscribe?.();
        signal.removeEventListener("abort", close);
        try {
          controller.close();
        } catch {}
      };

      closeStream = close;
      if (signal.aborted) {
        close();
        return;
      }
      signal.addEventListener("abort", close, { once: true });
      unsubscribe = subscribe((value) => {
        send(`data: ${JSON.stringify({ value })}\n\n`);
      });
    },
    cancel() {
      closeStream?.();
    },
  });
};
