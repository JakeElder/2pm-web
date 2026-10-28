import { beforeEach, describe, expect, mock, test } from "bun:test";

import type { Db } from "../src/lib/db";

const timerEvents: { name: string; fields: Record<string, unknown> }[] = [];

mock.module("../src/lib/log", () => ({
  Logger: class {
    static debug(): void {}
    static info(): void {}
    static warn(): void {}
    static error(): void {}
    static abuseProtectionEvaluated(): void {}
    static abuseProtectionFailed(): void {}
    static event(name: string, fields: Record<string, unknown>): void {
      timerEvents.push({ name, fields });
    }
  },
}));

const { EmailDelivery, scheduleTimerConfirmation } =
  await import("../src/lib/email-delivery");

const SESSION_ID = "019a1f2e-0000-7e5f-8a9b-0c1d2e3f4a5b";
const EMAIL_ID = "019a1f2e-3333-7e5f-8a9b-0c1d2e3f4a5b";

let txRows: { state: string; sessionId: string }[];
let updateSets: Record<string, unknown>[];
let notifies: unknown[];
let snapshotRows: {
  id: string;
  address: string;
  state: string;
  attempts: number;
  consumedAt: Date | null;
}[];
let failExecute: boolean;

// The drizzle chain surface used by EmailDelivery: tx select...for update,
// tx update, tx.execute (the pg_notify), and the snapshot select chain.
const fakeTx = {
  select: () => ({
    from: () => ({
      innerJoin: () => ({
        where: () => ({ for: () => Promise.resolve(txRows) }),
      }),
    }),
  }),
  update: () => ({
    set: (s: Record<string, unknown>) => ({
      where: () => {
        updateSets.push(s);
        return Promise.resolve();
      },
    }),
  }),
  execute: (s: unknown) => {
    notifies.push(s);
    return failExecute ? Promise.reject(new Error("boom")) : Promise.resolve();
  },
};

const fakeDb = {
  transaction: (cb: (tx: unknown) => Promise<unknown>) => cb(fakeTx),
  select: () => ({
    from: () => ({
      innerJoin: () => ({
        innerJoin: () => ({
          where: () => ({
            orderBy: () => ({ limit: () => Promise.resolve(snapshotRows) }),
          }),
        }),
      }),
    }),
  }),
} as unknown as Db;

beforeEach(() => {
  txRows = [];
  updateSets = [];
  notifies = [];
  snapshotRows = [];
  failExecute = false;
  timerEvents.length = 0;
});

describe("EmailDelivery.recordEvent", () => {
  test("applies a forward transition and notifies in the same tx", async () => {
    txRows = [{ state: "sending", sessionId: SESSION_ID }];
    const at = new Date("2026-10-25T12:00:00Z");
    const result = await EmailDelivery.recordEvent(
      fakeDb,
      EMAIL_ID,
      "sent",
      at,
    );
    expect(result).toBe("applied");
    expect(updateSets).toEqual([{ state: "sent", stateAt: at }]);
    expect(notifies).toHaveLength(1);
  });

  test("applies failed over sending, drops terminal-over-terminal", async () => {
    txRows = [{ state: "sending", sessionId: SESSION_ID }];
    expect(
      await EmailDelivery.recordEvent(fakeDb, EMAIL_ID, "failed", new Date()),
    ).toBe("applied");
    txRows = [{ state: "sent", sessionId: SESSION_ID }];
    expect(
      await EmailDelivery.recordEvent(fakeDb, EMAIL_ID, "failed", new Date()),
    ).toBe("stale");
    txRows = [{ state: "failed", sessionId: SESSION_ID }];
    expect(
      await EmailDelivery.recordEvent(fakeDb, EMAIL_ID, "sent", new Date()),
    ).toBe("stale");
  });

  test("drops a duplicate or regressive redelivery without a write", async () => {
    txRows = [{ state: "sent", sessionId: SESSION_ID }];
    const result = await EmailDelivery.recordEvent(
      fakeDb,
      EMAIL_ID,
      "sending",
      new Date(),
    );
    expect(result).toBe("stale");
    expect(updateSets).toHaveLength(0);
    expect(notifies).toHaveLength(0);
  });

  test("reports an unknown tag id without a write", async () => {
    const result = await EmailDelivery.recordEvent(
      fakeDb,
      EMAIL_ID,
      "sent",
      new Date(),
    );
    expect(result).toBe("unknown");
    expect(updateSets).toHaveLength(0);
    expect(notifies).toHaveLength(0);
  });
});

describe("EmailDelivery.latestForSession", () => {
  test("returns the latest send and verification state, or null", async () => {
    snapshotRows = [
      {
        id: EMAIL_ID,
        address: "jake@example.com",
        state: "sending",
        attempts: 0,
        consumedAt: null,
      },
    ];
    expect(await EmailDelivery.latestForSession(fakeDb, SESSION_ID)).toEqual({
      id: EMAIL_ID,
      address: "jake@example.com",
      state: "sending",
      verificationState: "idle",
    });
    snapshotRows = [
      {
        id: EMAIL_ID,
        address: "jake@example.com",
        state: "sent",
        attempts: 1,
        consumedAt: null,
      },
    ];
    expect(
      (await EmailDelivery.latestForSession(fakeDb, SESSION_ID))
        ?.verificationState,
    ).toBe("incorrect");
    snapshotRows = [
      {
        id: EMAIL_ID,
        address: "jake@example.com",
        state: "sent",
        attempts: 1,
        consumedAt: new Date(),
      },
    ];
    expect(
      (await EmailDelivery.latestForSession(fakeDb, SESSION_ID))
        ?.verificationState,
    ).toBe("valid");
    snapshotRows = [];
    expect(await EmailDelivery.latestForSession(fakeDb, SESSION_ID)).toBeNull();
  });
});

describe("scheduleTimerConfirmation", () => {
  const sleep = (ms: number): Promise<void> =>
    new Promise((resolve) => setTimeout(resolve, ms));

  test("applies the sent transition and notify after the delay", async () => {
    txRows = [{ state: "sending", sessionId: SESSION_ID }];
    scheduleTimerConfirmation(fakeDb, EMAIL_ID, 1);
    await sleep(30);
    expect(updateSets.map((s) => s.state)).toEqual(["sent"]);
    expect(notifies).toHaveLength(1);
    expect(timerEvents).toEqual([]);
  }, 5_000);

  test("emits one failure event when the transition cannot be applied", async () => {
    txRows = [{ state: "sending", sessionId: SESSION_ID }];
    failExecute = true;
    scheduleTimerConfirmation(fakeDb, EMAIL_ID, 1);
    await sleep(30);
    expect(timerEvents).toEqual([
      {
        name: "email.delivery.timer-failed",
        fields: {
          err: "TIMER_CONFIRMATION_FAILED",
          operation: "email-delivery.record-event",
          cause: "DB_OPERATION_FAILED",
        },
      },
    ]);
  }, 5_000);
});
