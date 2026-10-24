import { beforeEach, describe, expect, mock, test } from "bun:test";
import { createHash } from "node:crypto";
import type { Db } from "../src/lib/db";
import { emails } from "../src/lib/db/schema";
import { AppError, ErrorCode } from "../src/lib/errors";

const EMAIL_ID = "019a1f2e-1111-7e5f-8a9b-0c1d2e3f4a5b";
const CODE_ID = "019a1f2e-2222-7e5f-8a9b-0c1d2e3f4a5b";
const ADDRESS = "jake@2pm.io";

let emailInserts: Record<string, unknown>[];
let codeInserts: Record<string, unknown>[];
let codeUpdates: Record<string, unknown>[];
let codeDeletes: number;
let rendered: { code: string }[];
let sends: { url: string; init: RequestInit }[];
let sendRes: () => Response;

mock.module("../src/lib/config", () => ({
  config: { MAILER_URL: "http://test-mailer", MAILER_TOKEN: "test-token" },
}));
mock.module("../src/lib/templates", () => ({
  templates: { "verification-code": null },
  render: (_component: unknown, props: { code: string }) => {
    rendered.push(props);
    return Promise.resolve(`<html>code:${props.code}</html>`);
  },
}));

const { Verification } = await import("../src/lib/verification");

// The drizzle chain surface used by Verification.requestCode, with
// per-test capture of every write.
const fakeDb = {
  insert: (table: unknown) => ({
    values: (v: Record<string, unknown>) => {
      if (table === emails) {
        emailInserts.push(v);
        return {
          onConflictDoUpdate: () => ({
            returning: () => Promise.resolve([{ id: EMAIL_ID }]),
          }),
        };
      }
      codeInserts.push(v);
      return { returning: () => Promise.resolve([{ id: CODE_ID }]) };
    },
  }),
  update: () => ({
    set: (s: Record<string, unknown>) => ({
      where: () => {
        codeUpdates.push(s);
        return Promise.resolve();
      },
    }),
  }),
  delete: () => ({
    where: () => {
      codeDeletes += 1;
      return Promise.resolve();
    },
  }),
} as unknown as Db;

beforeEach(() => {
  emailInserts = [];
  codeInserts = [];
  codeUpdates = [];
  codeDeletes = 0;
  rendered = [];
  sends = [];
  sendRes = () => new Response(null, { status: 202 });
  global.fetch = mock((url: unknown, init: unknown) => {
    sends.push({ url: String(url), init: init as RequestInit });
    return Promise.resolve(sendRes());
  }) as unknown as typeof fetch;
});

describe("Verification.requestCode", () => {
  test("upserts the email, supersedes outstanding codes, stores only the hash", async () => {
    await Verification.requestCode(fakeDb, ADDRESS);
    expect(emailInserts).toEqual([{ address: ADDRESS }]);
    expect(codeUpdates).toEqual([{ consumedAt: expect.any(Date) }]);
    expect(codeInserts).toHaveLength(1);
    const code = rendered[0].code;
    expect(code).toMatch(/^[0-9]{6}$/);
    expect(codeInserts[0].emailId).toBe(EMAIL_ID);
    expect(codeInserts[0].codeHash).toBe(
      createHash("sha256").update(code).digest("hex"),
    );
    expect(codeInserts[0].codeHash).not.toBe(code);
    expect(codeInserts[0].expiresAt).toBeInstanceOf(Date);
    expect(codeDeletes).toBe(0);
  });

  test("sends the rendered template to the producer with bearer auth", async () => {
    await Verification.requestCode(fakeDb, ADDRESS);
    expect(sends).toHaveLength(1);
    const { url, init } = sends[0];
    expect(url).toBe("http://test-mailer/send");
    const headers = init.headers as Record<string, string>;
    expect(headers.authorization).toBe("Bearer test-token");
    const body = JSON.parse(init.body as string);
    expect(Object.keys(body).sort()).toEqual(["html", "lane", "subject", "to"]);
    expect(body.lane).toBe("king");
    expect(body.to).toBe(ADDRESS);
    expect(body.subject).toBe("Your 2pm verification code");
    expect(body.html).toContain(rendered[0].code);
  });

  test("deletes the code row and rethrows when the send fails", async () => {
    sendRes = () => new Response("boom", { status: 500 });
    const err = await Verification.requestCode(fakeDb, ADDRESS).catch((e) => e);
    expect(err).toBeInstanceOf(AppError);
    expect(err.code).toBe(ErrorCode.MAILER_POST_FAILED);
    expect(err.context).toMatchObject({
      url: "http://test-mailer/send",
      status: 500,
    });
    expect(codeDeletes).toBe(1);
  });
});
