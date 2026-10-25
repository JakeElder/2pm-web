import { beforeEach, describe, expect, test } from "bun:test";
import type { Db } from "../src/lib/db";
import { EmailDelivery } from "../src/lib/email-delivery";

const SESSION_ID = "019a1f2e-0000-7e5f-8a9b-0c1d2e3f4a5b";
const EMAIL_ID = "019a1f2e-3333-7e5f-8a9b-0c1d2e3f4a5b";

let txRows: { state: string; sessionId: string }[];
let updateSets: Record<string, unknown>[];
let notifies: unknown[];
let snapshotRows: { id: string; state: string }[];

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
    return Promise.resolve();
  },
};

const fakeDb = {
  transaction: (cb: (tx: unknown) => Promise<unknown>) => cb(fakeTx),
  select: () => ({
    from: () => ({
      innerJoin: () => ({
        where: () => ({
          orderBy: () => ({ limit: () => Promise.resolve(snapshotRows) }),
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
  test("returns the latest send id and state, or null", async () => {
    snapshotRows = [{ id: EMAIL_ID, state: "sending" }];
    expect(await EmailDelivery.latestForSession(fakeDb, SESSION_ID)).toEqual({
      id: EMAIL_ID,
      state: "sending",
    });
    snapshotRows = [];
    expect(await EmailDelivery.latestForSession(fakeDb, SESSION_ID)).toBeNull();
  });
});
