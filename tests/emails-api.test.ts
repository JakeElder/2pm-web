import { beforeEach, describe, expect, mock, test } from "bun:test";

import { AppError, ErrorCode } from "../src/lib/errors";
import { type EventName, EVENTS } from "../src/lib/events";
import { t } from "../src/lib/i18n/t";

let calls: { sessionId: string; address: string }[];
let checkCalls: { sessionId: string; code: string }[];
let checkResult: "incorrect" | "valid";
let capCalls: unknown[];
let submissionProtectionCalls: { req: Request; email: string }[];
let verificationProtectionCalls: Request[];
let impl: () => Promise<void>;
let capImpl: (token: unknown) => Promise<boolean>;
let submissionProtectionImpl: () => Promise<Response | null>;
let verificationProtectionImpl: () => Promise<Response | null>;
let sessionError: unknown;
let logs: { level: string; fields: Record<string, unknown>; msg: string }[];
let scheduled: string[];
let confirmation: "webhook" | "timer";

mock.module("../src/lib/cap", () => ({
  Cap: class {
    static async verify(token: unknown): Promise<boolean> {
      capCalls.push(token);
      return capImpl(token);
    }
  },
}));
mock.module("../src/lib/email-protection", () => ({
  EmailProtection: class {
    static async checkSubmission(
      req: Request,
      email: string,
    ): Promise<Response | null> {
      submissionProtectionCalls.push({ req, email });
      return submissionProtectionImpl();
    }
    static async checkVerification(req: Request): Promise<Response | null> {
      verificationProtectionCalls.push(req);
      return verificationProtectionImpl();
    }
  },
}));
mock.module("../src/lib/db", () => ({ db: null }));
mock.module("../src/lib/log", () => ({
  Logger: class {
    static debug(): void {}
    static info(): void {}
    static warn(): void {}
    static error(): void {}
    static abuseProtectionEvaluated(): void {}
    static abuseProtectionFailed(fields: {
      operation: "email-addresses.request-code";
      provider: "cap";
      outcome: "failed_closed";
      err: string;
    }): void {
      const name = "abuse.protection.failed";
      const def = EVENTS[name];
      logs.push({
        level: "error",
        fields: { "event.name": name, ...fields },
        msg: def.message,
      });
    }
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
      if (sessionError) {
        throw sessionError;
      }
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
    static async checkCode(
      _db: unknown,
      sessionId: string,
      code: string,
    ): Promise<"incorrect" | "valid"> {
      checkCalls.push({ sessionId, code });
      return checkResult;
    }
  },
}));
mock.module("../src/lib/runtime-config", () => ({
  runtimeConfig: {
    get(key: string): unknown {
      if (key === "delivery-confirmation") {
        return confirmation;
      }
      throw new Error(`unexpected runtime key ${key}`);
    },
  },
}));
mock.module("../src/lib/email-delivery", () => ({
  scheduleTimerConfirmation: (_db: unknown, id: string): void => {
    scheduled.push(id);
  },
}));

const { POST } = await import("../src/pages/_api/email-addresses");
const { POST: verifyEmail } =
  await import("../src/pages/_api/email-addresses/verify");

const CAP_TOKEN = "test-cap-token";
const validSubmission = () => ({
  email: "jake@2pm.io",
  capToken: CAP_TOKEN,
});

const post = (body: unknown) =>
  POST(
    new Request("http://test/email-addresses", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

const postCode = (body: unknown) =>
  verifyEmail(
    new Request("http://test/email-addresses/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

describe("POST /email-addresses", () => {
  beforeEach(() => {
    calls = [];
    checkCalls = [];
    checkResult = "valid";
    capCalls = [];
    submissionProtectionCalls = [];
    verificationProtectionCalls = [];
    impl = () => Promise.resolve();
    capImpl = (token) => Promise.resolve(token === CAP_TOKEN);
    submissionProtectionImpl = () => Promise.resolve(null);
    verificationProtectionImpl = () => Promise.resolve(null);
    sessionError = undefined;
    logs = [];
    scheduled = [];
    confirmation = "webhook";
  });

  test("accepts a valid email with 202", async () => {
    const res = await post(validSubmission());
    expect(res.status).toBe(202);
    expect(capCalls).toEqual([CAP_TOKEN]);
    expect(submissionProtectionCalls).toHaveLength(1);
    expect(submissionProtectionCalls[0].email).toBe("jake@2pm.io");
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
    expect(scheduled).toEqual([]);
  });

  test("schedules the sent transition when confirmation is timer", async () => {
    confirmation = "timer";
    const res = await post(validSubmission());
    expect(res.status).toBe(202);
    expect(scheduled).toEqual(["test-email"]);
  });

  test("rejects malformed bodies with 400 and never touches verification", async () => {
    expect((await post({ email: "nope" })).status).toBe(400);
    expect((await post({ email: 42 })).status).toBe(400);
    expect((await post({})).status).toBe(400);
    expect((await post("not json")).status).toBe(400);
    expect(calls).toHaveLength(0);
    expect(capCalls).toHaveLength(0);
    expect(submissionProtectionCalls).toHaveLength(0);
    expect(logs).toHaveLength(0);
  });

  test("rejects missing and malformed Cap tokens without verification work", async () => {
    for (const body of [
      { email: "jake@2pm.io" },
      { email: "jake@2pm.io", capToken: "" },
      { email: "jake@2pm.io", capToken: 42 },
    ]) {
      const res = await post(body);
      expect(res.status).toBe(400);
      expect(await res.text()).toBe("cap verification failed");
    }
    expect(calls).toHaveLength(0);
    expect(capCalls).toEqual([undefined, undefined, undefined]);
    expect(submissionProtectionCalls).toHaveLength(0);
    expect(logs).toEqual(
      Array(3).fill({
        level: "info",
        fields: {
          "event.name": "email.submission.rejected",
          reason: "cap_invalid",
        },
        msg: EVENTS["email.submission.rejected"].message,
      }),
    );
  });

  test("rejects invalid, expired, and replayed tokens without verification work", async () => {
    capImpl = () => Promise.resolve(false);
    for (const capToken of ["invalid", "expired", "replayed"]) {
      const res = await post({ email: "jake@2pm.io", capToken });
      expect(res.status).toBe(400);
    }
    expect(calls).toHaveLength(0);
    expect(logs.map((entry) => entry.fields)).toEqual(
      Array(3).fill({
        "event.name": "email.submission.rejected",
        reason: "cap_invalid",
      }),
    );
  });

  test("returns an Arcjet rejection after Cap without verification work", async () => {
    submissionProtectionImpl = () =>
      Promise.resolve(new Response("too many requests", { status: 429 }));
    const res = await post(validSubmission());
    expect(res.status).toBe(429);
    expect(await res.text()).toBe("too many requests");
    expect(capCalls).toEqual([CAP_TOKEN]);
    expect(submissionProtectionCalls).toHaveLength(1);
    expect(calls).toHaveLength(0);
  });

  test("maps a Cap provider failure to one registered 502 failure", async () => {
    capImpl = () =>
      Promise.reject(
        new AppError(ErrorCode.CAP_VERIFY_FAILED, {
          url: "http://cap.test/siteverify",
          status: 502,
          cause: "Error",
        }),
      );
    const res = await post(validSubmission());
    expect(res.status).toBe(502);
    expect(await res.text()).toBe("verification failed");
    expect(calls).toHaveLength(0);
    expect(logs).toEqual([
      {
        level: "error",
        fields: {
          "event.name": "abuse.protection.failed",
          operation: "email-addresses.request-code",
          provider: "cap",
          outcome: "failed_closed",
          err: ErrorCode.CAP_VERIFY_FAILED,
          code: ErrorCode.CAP_VERIFY_FAILED,
          url: "http://cap.test/siteverify",
          status: 502,
          cause: "Error",
        },
        msg: EVENTS["abuse.protection.failed"].message,
      },
    ]);
  });

  test("maps a send failure to 502", async () => {
    impl = () =>
      Promise.reject(
        new AppError(ErrorCode.MAILER_POST_FAILED, {
          url: "http://test-mailer/send",
          cause: "mailer down",
        }),
      );
    const res = await post(validSubmission());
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
    const res = await post(validSubmission());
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
    const res = await post(validSubmission());
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(t("failure.response.internal-error"));
    expect(logs[0]).toMatchObject({
      level: "error",
      fields: { "event.name": "server.request.failed" },
    });
  });
});

describe("POST /email-addresses/verify", () => {
  beforeEach(() => {
    checkCalls = [];
    checkResult = "valid";
    verificationProtectionCalls = [];
    verificationProtectionImpl = () => Promise.resolve(null);
  });

  test("returns the code check result", async () => {
    const valid = await postCode({ code: "123456" });
    expect(valid.status).toBe(200);
    expect(await valid.json()).toEqual({ state: "valid" });
    expect(checkCalls).toEqual([{ sessionId: "test-session", code: "123456" }]);

    checkResult = "incorrect";
    const incorrect = await postCode({ code: "654321" });
    expect(incorrect.status).toBe(200);
    expect(await incorrect.json()).toEqual({ state: "incorrect" });
    expect(verificationProtectionCalls).toHaveLength(2);
  });

  test("returns an Arcjet rate limit without checking the code", async () => {
    verificationProtectionImpl = () =>
      Promise.resolve(new Response("too many requests", { status: 429 }));
    const res = await postCode({ code: "123456" });
    expect(res.status).toBe(429);
    expect(await res.text()).toBe("too many requests");
    expect(verificationProtectionCalls).toHaveLength(1);
    expect(checkCalls).toHaveLength(0);
  });

  test("rejects malformed codes without checking", async () => {
    expect((await postCode({ code: "12345" })).status).toBe(400);
    expect((await postCode({ code: "1234567" })).status).toBe(400);
    expect((await postCode({ code: "abcdef" })).status).toBe(400);
    expect((await postCode({})).status).toBe(400);
    expect((await postCode("not json")).status).toBe(400);
    expect(checkCalls).toHaveLength(0);
    expect(verificationProtectionCalls).toHaveLength(0);
  });
});
