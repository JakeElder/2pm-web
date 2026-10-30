import { beforeEach, describe, expect, test } from "bun:test";

import type { Db } from "../src/lib/db";
import { EmailDelivery } from "../src/lib/email-delivery";
import { VERIFICATION_MAX_ATTEMPTS } from "../src/lib/schemas";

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
    expect(updateSets).toEqual([{ state: "sent", sentToProducerAt: at }]);
    expect(notifies).toHaveLength(1);
  });

  test("records optional provider delivery after producer acceptance", async () => {
    txRows = [{ state: "sent", sessionId: SESSION_ID }];
    const at = new Date("2026-10-25T12:01:00Z");
    expect(
      await EmailDelivery.recordEvent(fakeDb, EMAIL_ID, "delivered", at),
    ).toBe("applied");
    expect(updateSets).toEqual([{ state: "delivered", deliveredAt: at }]);
    expect(notifies).toHaveLength(1);
  });

  test("applies failure after acceptance and drops terminal transitions", async () => {
    txRows = [{ state: "sent", sessionId: SESSION_ID }];
    expect(
      await EmailDelivery.recordEvent(fakeDb, EMAIL_ID, "failed", new Date()),
    ).toBe("applied");
    txRows = [{ state: "delivered", sessionId: SESSION_ID }];
    expect(
      await EmailDelivery.recordEvent(fakeDb, EMAIL_ID, "failed", new Date()),
    ).toBe("stale");
    txRows = [{ state: "failed", sessionId: SESSION_ID }];
    expect(
      await EmailDelivery.recordEvent(
        fakeDb,
        EMAIL_ID,
        "delivered",
        new Date(),
      ),
    ).toBe("stale");
  });

  test("retains producer acceptance when a provider outcome arrives first", async () => {
    txRows = [{ state: "delivered", sessionId: SESSION_ID }];
    const at = new Date("2026-10-25T12:00:00Z");
    expect(await EmailDelivery.recordEvent(fakeDb, EMAIL_ID, "sent", at)).toBe(
      "stale",
    );
    expect(updateSets).toEqual([{ sentToProducerAt: at }]);
    expect(notifies).toHaveLength(0);
  });

  test("drops a regressive redelivery without a write", async () => {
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

  test("drops a duplicate redelivery without a write", async () => {
    txRows = [{ state: "sent", sessionId: SESSION_ID }];
    const result = await EmailDelivery.recordEvent(
      fakeDb,
      EMAIL_ID,
      "sent",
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
  test("maps a send snapshot and its verification state, or null", async () => {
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
        attempts: VERIFICATION_MAX_ATTEMPTS,
        consumedAt: null,
      },
    ];
    expect(
      (await EmailDelivery.latestForSession(fakeDb, SESSION_ID))
        ?.verificationState,
    ).toBe("locked");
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
