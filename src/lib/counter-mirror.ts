import { metrics } from "@opentelemetry/api";
import { sql } from "drizzle-orm";

import { Counter } from "./counter";
import { appDb, type Db } from "./db";
import { appState } from "./db/schema";
import { Hearts, HEARTS_STATE_ID } from "./hearts";
import { Logger } from "./log";

const HIT_COUNT_STATE_ID = "hit_count";
const MIRROR_INTERVAL_MS = 60_000;

export type CounterMirrorSnapshot = {
  heartCount: number;
  hitCount: number;
};

let latest: CounterMirrorSnapshot | undefined;
let started = false;

export const syncCounterMirror = async (
  db: Db,
): Promise<CounterMirrorSnapshot> => {
  const [hitCount, hearts] = await Promise.all([
    Counter.get(),
    Hearts.snapshot(db),
  ]);
  const snapshot = { heartCount: hearts.total, hitCount };
  await db
    .insert(appState)
    .values([
      { id: HEARTS_STATE_ID, value: snapshot.heartCount },
      { id: HIT_COUNT_STATE_ID, value: snapshot.hitCount },
    ])
    .onConflictDoUpdate({
      target: appState.id,
      set: { value: sql`excluded.value` },
    });
  latest = snapshot;
  return snapshot;
};

export const startCounterMirror = (db: Db = appDb): void => {
  if (started) {
    return;
  }
  started = true;
  const meter = metrics.getMeter("2pm-web");
  for (const [metric, key] of [
    ["x_2pm.heart_count", "heartCount"],
    ["x_2pm.hit_count", "hitCount"],
  ] as const) {
    meter.createObservableGauge(metric, { unit: "1" }).addCallback((result) => {
      if (latest) {
        result.observe(latest[key]);
      }
    });
  }
  let running = false;
  const run = async (): Promise<void> => {
    if (running) {
      return;
    }
    running = true;
    try {
      await syncCounterMirror(db);
    } catch (err) {
      Logger.event("counter.mirror.failed", {
        operation: "counter.mirror",
        err: String(err),
      });
    } finally {
      running = false;
    }
  };
  void run();
  setInterval(() => void run(), MIRROR_INTERVAL_MS).unref();
};
