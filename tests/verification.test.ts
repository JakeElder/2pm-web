import { createHash } from "node:crypto";

import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";

import type { Db } from "../src/lib/db";
import {
  emailAddresses,
  emails,
  verificationEmails,
} from "../src/lib/db/schema";
import { AppError, ErrorCode } from "../src/lib/errors";
import { VERIFICATION_MAX_ATTEMPTS } from "../src/lib/schemas";
import { configWith } from "./mocks/config";

const originalFetch = global.fetch;

const SESSION_ID = "019a1f2e-0000-7e5f-8a9b-0c1d2e3f4a5b";
const ADDRESS_ID = "019a1f2e-1111-7e5f-8a9b-0c1d2e3f4a5b";
const EMAIL_ID = "019a1f2e-3333-7e5f-8a9b-0c1d2e3f4a5b";
const ADDRESS = "jake@2pm.io";

let addressInserts: Record<string, unknown>[];
let emailInserts: Record<string, unknown>[];
let codeInserts: Record<string, unknown>[];
let stateSets: Record<string, unknown>[];
let deliveryRows: { state: string; sessionId: string }[];
let notifies: unknown[];
let verificationSets: Record<string, unknown>[];
let verifiedSets: Record<string, unknown>[];
let verificationRows: {
  id: string;
  addressId: string;
  codeHash: string;
  attempts: number;
  expiresAt: Date;
  consumedAt: Date | null;
}[];
let rendered: { code: string }[];
let sends: { url: string; init: RequestInit }[];
let sendRes: () => Response;
let updateError: Error | null;
let lane: "mailpace" | "king" | "maileroo";

mock.module("../src/lib/config", () => ({
  config: configWith({
    MAIL_PRODUCER_URL: "http://test-mailer",
    MAIL_PRODUCER_BEARER_AUTH_TOKEN: "test-token",
    LOG_LEVEL: "info",
  }),
}));
mock.module("../src/lib/runtime-config", () => ({
  runtimeConfig: {
    get: (key: string) => {
      if (key === "mail-lane") {
        return lane;
      }
      throw new Error(`Unexpected runtime config key: ${key}`);
    },
  },
}));
mock.module("../src/lib/templates", () => ({
  templates: { "verification-code": null },
  render: (_component: unknown, props: { code: string }) => {
    rendered.push(props);
    return Promise.resolve(`<html>code:${props.code}</html>`);
  },
}));

const { Verification } = await import("../src/lib/verification");

// The drizzle chain surface used by Verification, with per-test write capture.
const fakeTx = {
  select: () => ({
    from: (table: unknown) =>
      table === emails
        ? {
            innerJoin: () => ({
              where: () => ({ for: () => Promise.resolve(deliveryRows) }),
            }),
          }
        : {
            innerJoin: () => ({
              innerJoin: () => ({
                where: () => ({
                  orderBy: () => ({
                    limit: () => ({
                      for: () => Promise.resolve(verificationRows),
                    }),
                  }),
                }),
              }),
            }),
          },
  }),
  update: (table: unknown) => ({
    set: (s: Record<string, unknown>) => ({
      where: () => {
        if (table === emails) {
          stateSets.push(s);
        }
        if (table === verificationEmails) {
          verificationSets.push(s);
        }
        if (table === emailAddresses) {
          verifiedSets.push(s);
        }
        return updateError ? Promise.reject(updateError) : Promise.resolve();
      },
    }),
  }),
  execute: (statement: unknown) => {
    notifies.push(statement);
    return Promise.resolve();
  },
};

const fakeDb = {
  insert: (table: unknown) => ({
    values: (v: Record<string, unknown>) => {
      if (table === emailAddresses) {
        addressInserts.push(v);
        return {
          onConflictDoUpdate: () => ({
            returning: () => Promise.resolve([{ id: ADDRESS_ID }]),
          }),
        };
      }
      if (table === emails) {
        emailInserts.push(v);
        return { returning: () => Promise.resolve([{ id: EMAIL_ID }]) };
      }
      codeInserts.push(v);
      return Promise.resolve();
    },
  }),
  update: fakeTx.update,
  transaction: (cb: (tx: unknown) => Promise<unknown>) => cb(fakeTx),
} as unknown as Db;

afterAll(() => {
  global.fetch = originalFetch;
});

beforeEach(() => {
  addressInserts = [];
  emailInserts = [];
  codeInserts = [];
  stateSets = [];
  deliveryRows = [{ state: "submitted", sessionId: SESSION_ID }];
  notifies = [];
  verificationSets = [];
  verifiedSets = [];
  verificationRows = [];
  rendered = [];
  sends = [];
  updateError = null;
  lane = "mailpace";
  sendRes = () => new Response(null, { status: 202 });
  global.fetch = mock((url: unknown, init: unknown) => {
    sends.push({ url: String(url), init: init as RequestInit });
    return Promise.resolve(sendRes());
  }) as unknown as typeof fetch;
});

describe("Verification.requestCode", () => {
  test("upserts the address for the session and stores only the hash", async () => {
    const result = await Verification.requestCode(fakeDb, SESSION_ID, ADDRESS);
    expect(result).toEqual({ emailId: EMAIL_ID });
    expect(addressInserts).toEqual([
      { sessionId: SESSION_ID, address: ADDRESS },
    ]);
    expect(emailInserts).toEqual([
      { addressId: ADDRESS_ID, kind: "verification" },
    ]);
    expect(codeInserts).toHaveLength(1);
    const code = rendered[0].code;
    expect(code).toMatch(/^[0-9]{6}$/);
    expect(codeInserts[0].emailId).toBe(EMAIL_ID);
    expect(codeInserts[0].codeHash).toBe(
      createHash("sha256").update(code).digest("hex"),
    );
    expect(codeInserts[0].codeHash).not.toBe(code);
    expect(codeInserts[0].expiresAt).toBeInstanceOf(Date);
    expect(stateSets).toEqual([
      { state: "sent", sentToProducerAt: expect.any(Date) },
    ]);
    expect(notifies).toHaveLength(1);
  });

  test("sends the rendered template to the producer with bearer auth", async () => {
    await Verification.requestCode(fakeDb, SESSION_ID, ADDRESS);
    expect(sends).toHaveLength(1);
    const { url, init } = sends[0];
    expect(url).toBe("http://test-mailer/send");
    const headers = init.headers as Record<string, string>;
    expect(headers.authorization).toBe("Bearer test-token");
    const body = JSON.parse(init.body as string);
    expect(Object.keys(body).sort()).toEqual([
      "html",
      "lane",
      "subject",
      "tag",
      "to",
    ]);
    expect(body.lane).toBe("mailpace");
    expect(body.to).toBe(ADDRESS);
    expect(body.subject).toBe("Your 2pm verification code");
    expect(body.tag).toBe(`2pm-web:verification:${EMAIL_ID}`);
    expect(body.html).toContain(rendered[0].code);
  });

  for (const configuredLane of ["king", "maileroo"] as const) {
    test(`uses the configured ${configuredLane} mail lane`, async () => {
      lane = configuredLane;
      await Verification.requestCode(fakeDb, SESSION_ID, ADDRESS);
      const body = JSON.parse(sends[0].init.body as string);
      expect(body.lane).toBe(configuredLane);
    });
  }

  test("marks the send failed and rethrows when the send fails", async () => {
    sendRes = () => new Response("boom", { status: 500 });
    const err = await Verification.requestCode(
      fakeDb,
      SESSION_ID,
      ADDRESS,
    ).catch((e) => e);
    expect(err).toBeInstanceOf(AppError);
    expect(err.code).toBe(ErrorCode.MAILER_POST_FAILED);
    expect(err.context).toMatchObject({
      url: "http://test-mailer/send",
      status: 500,
    });
    expect(stateSets).toEqual([{ state: "failed" }]);
  });

  test("preserves the mailer failure when the failed-state update also fails", async () => {
    sendRes = () => new Response("boom", { status: 500 });
    updateError = new Error("db down");
    const err = await Verification.requestCode(
      fakeDb,
      SESSION_ID,
      ADDRESS,
    ).catch((e) => e);
    expect(err).toBeInstanceOf(AppError);
    expect(err.code).toBe(ErrorCode.MAILER_POST_FAILED);
    expect(err.context).toMatchObject({
      status: 500,
      compensationCause: "Error",
    });
  });
});

describe("Verification.checkCode", () => {
  const row = () => ({
    id: "019a1f2e-4444-7e5f-8a9b-0c1d2e3f4a5b",
    addressId: ADDRESS_ID,
    codeHash: Verification.hashCode("123456"),
    attempts: 0,
    expiresAt: new Date(Date.now() + 60_000),
    consumedAt: null,
  });

  test("consumes a valid code and verifies its address", async () => {
    verificationRows = [row()];
    expect(await Verification.checkCode(fakeDb, SESSION_ID, "123456")).toBe(
      "valid",
    );
    expect(verificationSets).toEqual([{ consumedAt: expect.any(Date) }]);
    expect(verifiedSets).toEqual([{ verifiedAt: expect.any(Date) }]);
  });

  test("records an incorrect attempt without verifying the address", async () => {
    verificationRows = [{ ...row(), attempts: 2 }];
    expect(await Verification.checkCode(fakeDb, SESSION_ID, "654321")).toBe(
      "incorrect",
    );
    expect(verificationSets).toEqual([{ attempts: 3 }]);
    expect(verifiedSets).toHaveLength(0);
  });

  test("rejects expired and consumed codes", async () => {
    verificationRows = [{ ...row(), expiresAt: new Date(Date.now() - 1_000) }];
    expect(await Verification.checkCode(fakeDb, SESSION_ID, "123456")).toBe(
      "incorrect",
    );
    verificationRows = [{ ...row(), consumedAt: new Date() }];
    expect(await Verification.checkCode(fakeDb, SESSION_ID, "123456")).toBe(
      "incorrect",
    );
    expect(verificationSets).toEqual([{ attempts: 1 }, { attempts: 1 }]);
    expect(verifiedSets).toHaveLength(0);
  });

  test("accepts a correct code on the final available attempt", async () => {
    verificationRows = [{ ...row(), attempts: VERIFICATION_MAX_ATTEMPTS - 1 }];
    expect(await Verification.checkCode(fakeDb, SESSION_ID, "123456")).toBe(
      "valid",
    );
    expect(verifiedSets).toEqual([{ verifiedAt: expect.any(Date) }]);
  });

  test("locks on the final failed attempt and rejects subsequent guesses", async () => {
    verificationRows = [{ ...row(), attempts: VERIFICATION_MAX_ATTEMPTS - 1 }];
    expect(await Verification.checkCode(fakeDb, SESSION_ID, "654321")).toBe(
      "locked",
    );
    expect(verificationSets).toEqual([{ attempts: VERIFICATION_MAX_ATTEMPTS }]);

    verificationRows = [{ ...row(), attempts: VERIFICATION_MAX_ATTEMPTS }];
    expect(await Verification.checkCode(fakeDb, SESSION_ID, "123456")).toBe(
      "locked",
    );
    expect(verificationSets).toHaveLength(1);
    expect(verifiedSets).toHaveLength(0);
  });

  test("returns incorrect when the session has no verification send", async () => {
    expect(await Verification.checkCode(fakeDb, SESSION_ID, "123456")).toBe(
      "incorrect",
    );
    expect(verificationSets).toHaveLength(0);
    expect(verifiedSets).toHaveLength(0);
  });
});
