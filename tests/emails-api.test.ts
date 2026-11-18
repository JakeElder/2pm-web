import { SpanKind } from "@opentelemetry/api";
import { beforeEach, describe, expect, mock, test } from "bun:test";

import { AppError, ErrorCode } from "../src/lib/errors";
import { t } from "../src/lib/i18n/t";
import type { VerificationResult } from "../src/lib/schemas";
import { runWithSession } from "../src/lib/session-request";
import { traceSampleBucket } from "../src/lib/trace-sampling";
import { configWith } from "./mocks/config";
import { expectLog, makeLogger } from "./mocks/log";
import { memory, provider } from "./tracing";

let calls: { sessionId: string; address: string; locale: "en" | "th" }[];
let checkCalls: { sessionId: string; code: string }[];
let sessionLocale: "en" | "th";
let checkResult: VerificationResult;
let capCalls: unknown[];
let submissionProtectionCalls: { req: Request; operation: string }[];
let impl: () => Promise<void>;
let capImpl: (token: unknown) => Promise<boolean>;
let submissionProtectionImpl: () => Promise<Response | null>;
let sessionError: unknown;
let ensureCalls: number;
let localeCalls: number;

class ResendCooldownError extends Error {
  constructor(readonly retryAfterSeconds: number) {
    super("cooldown");
  }
}

const { Logger, logs } = makeLogger();

mock.module("../src/lib/config", () => ({ config: configWith() }));
mock.module("../src/lib/cap", () => ({
  Cap: class {
    static async verify(token: unknown): Promise<boolean> {
      capCalls.push(token);
      return capImpl(token);
    }
  },
}));
mock.module("../src/lib/rate-limit-protection", () => ({
  RateLimitProtection: class {
    static async check(
      req: Request,
      operation: string,
    ): Promise<Response | null> {
      submissionProtectionCalls.push({ req, operation });
      return submissionProtectionImpl();
    }
  },
}));
mock.module("../src/lib/db", () => ({ appDb: null }));
mock.module("../src/lib/log", () => ({ Logger }));
mock.module("../src/lib/session", () => ({
  Session: class {
    static readonly COOKIE = "2pm_session_id";
    static readonly TTL_MS = 30 * 24 * 60 * 60 * 1000;
    static async ensure(
      _db?: unknown,
      _presented?: string,
      initialLocale?: "en" | "th",
    ): Promise<{ id: string; locale: "en" | "th" }> {
      ensureCalls += 1;
      if (sessionError) {
        throw sessionError;
      }
      return { id: "test-session", locale: initialLocale ?? sessionLocale };
    }
    static async getLocale(): Promise<"en" | "th"> {
      localeCalls += 1;
      return sessionLocale;
    }
  },
}));
mock.module("../src/lib/verification", () => ({
  ResendCooldownError,
  Verification: class {
    static async requestCode(
      _db: unknown,
      sessionId: string,
      address: string,
      locale: "en" | "th",
    ): Promise<{ emailId: string }> {
      calls.push({ sessionId, address, locale });
      await impl();
      return { emailId: "test-email" };
    }
    static async checkCode(
      _db: unknown,
      sessionId: string,
      code: string,
    ): Promise<VerificationResult> {
      checkCalls.push({ sessionId, code });
      return checkResult;
    }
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
    impl = () => Promise.resolve();
    capImpl = (token) => Promise.resolve(token === CAP_TOKEN);
    submissionProtectionImpl = () => Promise.resolve(null);
    sessionError = undefined;
    sessionLocale = "en";
    ensureCalls = 0;
    localeCalls = 0;
    logs.length = 0;
    memory.reset();
  });

  test("accepts a valid email with 202", async () => {
    const res = await post(validSubmission());
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ resendInSeconds: 60 });
    expect(res.headers.get("set-cookie")).toContain(
      "2pm_session_id=test-session",
    );
    expect(capCalls).toEqual([CAP_TOKEN]);
    expect(submissionProtectionCalls).toHaveLength(1);
    expect(submissionProtectionCalls[0].operation).toBe(
      "email-addresses.request-code",
    );
    expect(calls).toEqual([
      { sessionId: "test-session", address: "jake@2pm.io", locale: "en" },
    ]);
    expect(ensureCalls).toBe(1);
    expect(localeCalls).toBe(0);
    expect(logs).toEqual([
      expectLog("email.submission.accepted", { emailId: "test-email" }),
    ]);
  });

  test("returns the remaining cooldown with Retry-After", async () => {
    impl = () => Promise.reject(new ResendCooldownError(17));
    const res = await post(validSubmission());
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("17");
    expect(await res.text()).toBe("resend cooldown active");
    expect(logs).not.toContainEqual(
      expectLog("email.submission.accepted", { emailId: "test-email" }),
    );
  });

  test("ensures the session locally and reuses the request locale", async () => {
    const res = await runWithSession({ id: "als-session", locale: "th" }, () =>
      post(validSubmission()),
    );
    expect(res.status).toBe(202);
    expect(ensureCalls).toBe(1);
    expect(localeCalls).toBe(0);
    expect(calls).toEqual([
      { sessionId: "test-session", address: "jake@2pm.io", locale: "th" },
    ]);
  });

  test("uses the durable session locale for verification email", async () => {
    sessionLocale = "th";
    const res = await post(validSubmission());
    expect(res.status).toBe(202);
    expect(calls).toEqual([
      { sessionId: "test-session", address: "jake@2pm.io", locale: "th" },
    ]);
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
      expect(await res.text()).toBe(
        t("failure.response.cap-verification-failed"),
      );
    }
    expect(calls).toHaveLength(0);
    expect(capCalls).toEqual([undefined, undefined, undefined]);
    expect(submissionProtectionCalls).toHaveLength(0);
    expect(logs).toEqual(
      Array(3).fill(
        expectLog("email.submission.rejected", { reason: "cap_invalid" }),
      ),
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
      Array(3).fill(
        expectLog("email.submission.rejected", { reason: "cap_invalid" })
          .fields,
      ),
    );
  });

  test("returns a rate-limit rejection after Cap without verification work", async () => {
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
    expect(await res.text()).toBe(t("failure.response.verification-failed"));
    expect(calls).toHaveLength(0);
    expect(logs).toEqual([
      expectLog(
        "abuse.protection.failed",
        {
          operation: "email-addresses.request-code",
          provider: "cap",
          outcome: "failed_closed",
          err: ErrorCode.CAP_VERIFY_FAILED,
          code: ErrorCode.CAP_VERIFY_FAILED,
          url: "http://cap.test/siteverify",
          status: 502,
          cause: "Error",
        },
        "error",
      ),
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
    expect(res.headers.get("set-cookie")).toContain(
      "2pm_session_id=test-session",
    );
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

  test("extracts validated e2e baggage as a SERVER boundary", async () => {
    await provider.forceFlush();
    memory.reset();
    const res = await POST(
      new Request("http://test/email-addresses", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          traceparent:
            "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
          baggage:
            "e2e.suite=2pm-web-mail-flow,e2e.run_id=01234567-89ab-cdef-0123-456789abcdef,junk=1",
        },
        body: JSON.stringify(validSubmission()),
      }),
    );
    expect(res.status).toBe(202);
    await provider.forceFlush();
    const span = memory
      .getFinishedSpans()
      .find((s) => s.name === "email-addresses.request-code");
    expect(span).toBeDefined();
    expect(span!.kind).toBe(SpanKind.SERVER);
    expect(span!.attributes).toMatchObject({
      "http.route": "/email-addresses",
      "telemetry.class": "interactive",
      "telemetry.sample.bucket": traceSampleBucket("test-session"),
      "e2e.suite": "2pm-web-mail-flow",
      "e2e.run_id": "01234567-89ab-cdef-0123-456789abcdef",
    });
  });
});

describe("POST /email-addresses/verify", () => {
  beforeEach(() => {
    checkCalls = [];
    checkResult = "valid";
    ensureCalls = 0;
    localeCalls = 0;
  });

  test("ensures the session locally for code verification", async () => {
    const res = await runWithSession({ id: "als-session", locale: "en" }, () =>
      postCode({ code: "123456" }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ state: "valid" });
    expect(ensureCalls).toBe(1);
    expect(checkCalls).toEqual([{ sessionId: "test-session", code: "123456" }]);
  });

  test("returns the code check result", async () => {
    const valid = await postCode({ code: "123456" });
    expect(valid.status).toBe(200);
    expect(valid.headers.get("set-cookie")).toContain(
      "2pm_session_id=test-session",
    );
    expect(await valid.json()).toEqual({ state: "valid" });
    expect(checkCalls).toEqual([{ sessionId: "test-session", code: "123456" }]);

    checkResult = "incorrect";
    const incorrect = await postCode({ code: "654321" });
    expect(incorrect.status).toBe(200);
    expect(await incorrect.json()).toEqual({ state: "incorrect" });
    checkResult = "locked";
    const locked = await postCode({ code: "123456" });
    expect(locked.status).toBe(200);
    expect(await locked.json()).toEqual({ state: "locked" });
    expect(checkCalls).toHaveLength(3);
  });

  test("rejects malformed codes without checking", async () => {
    expect((await postCode({ code: "12345" })).status).toBe(400);
    expect((await postCode({ code: "1234567" })).status).toBe(400);
    expect((await postCode({ code: "abcdef" })).status).toBe(400);
    expect((await postCode({})).status).toBe(400);
    expect((await postCode("not json")).status).toBe(400);
    expect(checkCalls).toHaveLength(0);
  });
});
