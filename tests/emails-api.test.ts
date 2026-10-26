import { beforeEach, describe, expect, mock, test } from "bun:test";
import { AppError, ErrorCode } from "../src/lib/errors";
import { EVENTS, type EventName } from "../src/lib/events";
import { t } from "../src/lib/i18n/t";

let calls: { sessionId: string; address: string }[];
let impl: () => Promise<void>;
let sessionError: unknown;
let logs: { level: string; fields: Record<string, unknown>; msg: string }[];

mock.module("../src/lib/db", () => ({ db: null }));
mock.module("../src/lib/log", () => ({
  Logger: class {
    static debug(): void {}
    static info(): void {}
    static warn(): void {}
    static error(): void {}
    static event(name: EventName, fields: object): void {
      const def = EVENTS[name];
      logs.push({
        level: def.level,
        fields: { "event.name": name, ...fields },
        msg: def.message,
      });
    }
  },
}));
mock.module("../src/lib/session", () => ({
  Session: class {
    static readonly COOKIE = "2pm_session_id";
    static async ensure(): Promise<{ id: string }> {
      if (sessionError) throw sessionError;
      return { id: "test-session" };
    }
  },
}));
mock.module("../src/lib/verification", () => ({
  Verification: class {
    static async requestCode(
      _db: unknown,
      sessionId: string,
      address: string,
    ): Promise<{ emailId: string }> {
      calls.push({ sessionId, address });
      await impl();
      return { emailId: "test-email" };
    }
  },
}));

const { POST } = await import("../src/pages/_api/emails");

const post = (body: unknown) =>
  POST(
    new Request("http://test/emails", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

describe("POST /emails", () => {
  beforeEach(() => {
    calls = [];
    impl = () => Promise.resolve();
    sessionError = undefined;
    logs = [];
  });

  test("accepts a valid email with 202", async () => {
    const res = await post({ email: "jake@2pm.io" });
    expect(res.status).toBe(202);
    expect(calls).toEqual([
      { sessionId: "test-session", address: "jake@2pm.io" },
    ]);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      level: "info",
      fields: {
        "event.name": "email.submission.accepted",
        emailId: "test-email",
      },
      msg: EVENTS["email.submission.accepted"].message,
    });
  });

  test("rejects malformed bodies with 400 and never touches verification", async () => {
    expect((await post({ email: "nope" })).status).toBe(400);
    expect((await post({ email: 42 })).status).toBe(400);
    expect((await post({})).status).toBe(400);
    expect((await post("not json")).status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  test("maps a send failure to 502", async () => {
    impl = () =>
      Promise.reject(
        new AppError(ErrorCode.MAILER_POST_FAILED, {
          url: "http://test-mailer/send",
          cause: "mailer down",
        }),
      );
    const res = await post({ email: "jake@2pm.io" });
    expect(res.status).toBe(502);
    expect(logs[0]).toMatchObject({
      level: "error",
      fields: {
        "event.name": "email.submission.failed",
        err: ErrorCode.MAILER_POST_FAILED,
        url: "http://test-mailer/send",
      },
    });
  });

  test("maps a session database failure to a generic 500", async () => {
    sessionError = new AppError(ErrorCode.DB_OPERATION_FAILED, {
      operation: "session.ensure",
      cause: "Error",
    });
    const res = await post({ email: "jake@2pm.io" });
    expect(res.status).toBe(500);
    expect(calls).toHaveLength(0);
    expect(logs[0]).toMatchObject({
      fields: {
        "event.name": "server.request.failed",
        code: ErrorCode.DB_OPERATION_FAILED,
        operation: "session.ensure",
      },
    });
  });

  test("maps an unexpected failure to a generic 500", async () => {
    impl = () => Promise.reject(new Error("unexpected"));
    const res = await post({ email: "jake@2pm.io" });
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(t("failure.response.internal-error"));
    expect(logs[0]).toMatchObject({
      level: "error",
      fields: { "event.name": "server.request.failed" },
    });
  });
});
