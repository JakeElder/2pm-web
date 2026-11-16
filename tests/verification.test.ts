import { createHash } from "node:crypto";

import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

import type { Db } from "../src/lib/db";
import {
  emailAddresses,
  emails,
  sessions,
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

let executed: SQL[];
let executeResults: ({ rows: Record<string, unknown>[] } | Error)[];
let stateSets: Record<string, unknown>[];
let latestSendRows: { createdAt: Date; state: string }[];
let sessionLocks: number;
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
let rendered: { code: string; locale: "en" | "th" }[];
let sends: { url: string; init: RequestInit }[];
let sendRes: () => Response;
let updateError: Error | null;

mock.module("../src/lib/config", () => ({
  config: configWith({
    MAIL_PRODUCER_URL: "http://test-mailer",
    MAIL_PRODUCER_BEARER_AUTH_TOKEN: "test-token",
    LOG_LEVEL: "info",
  }),
}));
mock.module("../src/lib/templates", () => ({
  templates: { "verification-code": null },
  getSubject: (_template: string, locale: "en" | "th") =>
    locale === "th" ? "รหัสยืนยัน 2pm ของคุณ" : "Your 2pm verification code",
  render: (
    _component: unknown,
    props: { code: string; locale: "en" | "th" },
  ) => {
    rendered.push(props);
    return Promise.resolve(`<html>code:${props.code}</html>`);
  },
}));

const { ResendCooldownError, Verification } =
  await import("../src/lib/verification");

// The drizzle chain surface used by Verification, with per-test write capture.
// executeResults fronts the requestCode insert; later calls (recordEvent)
// fall through to the applied notify outcome.
const executeStatement = (statement: SQL) => {
  executed.push(statement);
  const result = executeResults.shift();
  return result instanceof Error
    ? Promise.reject(result)
    : Promise.resolve(result ?? { rows: [{ outcome: "applied" }] });
};

const fakeTx = {
  select: () => ({
    from: (table: unknown) =>
      table === sessions
        ? {
            where: () => ({
              for: () => {
                sessionLocks += 1;
                return Promise.resolve([{ id: SESSION_ID }]);
              },
            }),
          }
        : table === emails
          ? {
              innerJoin: () => ({
                where: () => ({
                  orderBy: () => ({
                    limit: () => Promise.resolve(latestSendRows),
                  }),
                }),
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
  execute: executeStatement,
};

const fakeDb = {
  update: fakeTx.update,
  execute: executeStatement,
  transaction: (cb: (tx: unknown) => Promise<unknown>) => cb(fakeTx),
} as unknown as Db;

afterAll(() => {
  global.fetch = originalFetch;
});

beforeEach(() => {
  executed = [];
  executeResults = [{ rows: [{ email_id: EMAIL_ID }] }];
  stateSets = [];
  latestSendRows = [];
  sessionLocks = 0;
  verificationSets = [];
  verifiedSets = [];
  verificationRows = [];
  rendered = [];
  sends = [];
  updateError = null;
  sendRes = () => new Response(null, { status: 202 });
  global.fetch = mock((url: unknown, init: unknown) => {
    sends.push({ url: String(url), init: init as RequestInit });
    return Promise.resolve(sendRes());
  }) as unknown as typeof fetch;
});

describe("Verification.requestCode", () => {
  test("stores the address, send, and hashed code in one statement", async () => {
    const result = await Verification.requestCode(fakeDb, SESSION_ID, ADDRESS);
    expect(result).toEqual({ emailId: EMAIL_ID });
    expect(stateSets).toHaveLength(0);
    expect(sessionLocks).toBe(1);
    expect(executed).toHaveLength(2); // the insert statement, then recordEvent

    const query = new PgDialect().sqlToQuery(executed[0]);
    expect(query.sql).toContain("WITH address AS (");
    expect(query.sql).toContain(
      "INSERT INTO email_addresses (session_id, address)",
    );
    expect(query.sql).toMatch(
      /ON CONFLICT \(session_id, address\) DO UPDATE SET address = \$\d+/,
    );
    expect(query.sql).toContain("INSERT INTO emails (address_id, kind)");
    expect(query.sql).toContain(
      "INSERT INTO verification_emails (email_id, code_hash, expires_at)",
    );
    expect(query.sql).toContain("RETURNING email_id");
    expect(query.sql).not.toContain("BEGIN");

    const code = rendered[0].code;
    expect(code).toMatch(/^[0-9]{6}$/);
    expect(query.params).toEqual([
      SESSION_ID,
      ADDRESS,
      ADDRESS,
      "verification",
      createHash("sha256").update(code).digest("hex"),
      expect.any(Date),
    ]);
    expect(query.params[4]).not.toBe(code);
    const expiresAt = query.params[5] as Date;
    expect(expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(expiresAt.getTime()).toBeLessThanOrEqual(
      Date.now() + Verification.CODE_TTL_MS,
    );

    // recordEvent applies the sent transition; publication happens in the
    // bus after commit, not in this statement
    const record = new PgDialect().sqlToQuery(executed[1]);
    expect(record.sql).not.toContain("pg_notify");
    expect(record.sql).toContain("AS outcome");
    expect(record.params).toContain("sent");
  });

  test("rejects a resend during the cooldown before inserting or sending", async () => {
    latestSendRows = [{ createdAt: new Date(), state: "sent" }];
    const err = await Verification.requestCode(
      fakeDb,
      SESSION_ID,
      ADDRESS,
    ).catch((e) => e);
    expect(err).toBeInstanceOf(ResendCooldownError);
    expect(err.retryAfterSeconds).toBeGreaterThan(0);
    expect(sessionLocks).toBe(1);
    expect(executed).toHaveLength(0);
    expect(sends).toHaveLength(0);
  });

  test("permits an immediate retry after a delivery failure", async () => {
    latestSendRows = [{ createdAt: new Date(), state: "failed" }];
    await Verification.requestCode(fakeDb, SESSION_ID, ADDRESS);
    expect(sends).toHaveLength(1);
    expect(executed).toHaveLength(2);
  });

  test("sends the rendered template to the producer with bearer auth", async () => {
    await Verification.requestCode(fakeDb, SESSION_ID, ADDRESS);
    expect(sends).toHaveLength(1);
    const { url, init } = sends[0];
    expect(url).toBe("http://test-mailer/send");
    const headers = init.headers as Record<string, string>;
    expect(headers.authorization).toBe("Bearer test-token");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const body = JSON.parse(init.body as string);
    expect(Object.keys(body).sort()).toEqual(["html", "subject", "tag", "to"]);
    expect(body.to).toBe(ADDRESS);
    expect(body.subject).toBe("Your 2pm verification code");
    expect(body.tag).toBe(`2pm-web:verification:${EMAIL_ID}`);
    expect(body.html).toContain(rendered[0].code);
  });

  test("uses Thai for the template and subject", async () => {
    await Verification.requestCode(fakeDb, SESSION_ID, ADDRESS, "th");
    expect(rendered[0].locale).toBe("th");
    const body = JSON.parse(sends[0].init.body as string);
    expect(body.subject).toBe("รหัสยืนยัน 2pm ของคุณ");
  });

  test("uses English email templates for French and Japanese", async () => {
    for (const locale of ["fr", "ja"] as const) {
      await Verification.requestCode(fakeDb, SESSION_ID, ADDRESS, locale);
      expect(rendered.at(-1)?.locale).toBe("en");
      const body = JSON.parse(sends.at(-1)!.init.body as string);
      expect(body.subject).toBe("Your 2pm verification code");
    }
  });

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

  test("sends nothing when the insert statement fails", async () => {
    executeResults = [new Error("insert failed")];
    const err = await Verification.requestCode(
      fakeDb,
      SESSION_ID,
      ADDRESS,
    ).catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(AppError);
    expect(executed).toHaveLength(1);
    expect(sends).toHaveLength(0);
    expect(stateSets).toHaveLength(0);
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
