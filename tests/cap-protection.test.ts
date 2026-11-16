import { beforeEach, describe, expect, mock, test } from "bun:test";

import { AppError, ErrorCode } from "../src/lib/errors";
import type { CapOperation } from "../src/lib/events";
import { t } from "../src/lib/i18n/t";
import { expectLog, makeLogger } from "./mocks/log";

let capResult: boolean;
let capError: unknown;
let capCalls: { token: unknown; operation: CapOperation }[];

const { Logger, logs } = makeLogger();

mock.module("../src/lib/cap", () => ({
  Cap: class {
    static async verify(
      token: unknown,
      operation: CapOperation,
    ): Promise<boolean> {
      capCalls.push({ token, operation });
      if (capError) {
        throw capError;
      }
      return capResult;
    }
  },
}));
mock.module("../src/lib/log", () => ({ Logger }));

const { CapProtection } = await import("../src/lib/cap-protection");

beforeEach(() => {
  capResult = true;
  capError = undefined;
  capCalls = [];
  logs.length = 0;
});

describe("CapProtection.check", () => {
  test("allows valid tokens", async () => {
    expect(await CapProtection.check("cap-token", "api.rx-claims")).toBeNull();
    expect(capCalls).toEqual([
      { token: "cap-token", operation: "api.rx-claims" },
    ]);
    expect(logs).toEqual([]);
  });

  test("maps claim token rejection to one 400 response and event", async () => {
    capResult = false;
    const res = await CapProtection.check("bad-token", "api.rx-claims");
    expect(res?.status).toBe(400);
    expect(await res?.text()).toBe(
      t("failure.response.cap-verification-failed"),
    );
    expect(logs).toEqual([
      expectLog("rx.claim.rejected", { reason: "cap_invalid" }),
    ]);
  });

  test("maps email token rejection to one 400 response and event", async () => {
    capResult = false;
    const res = await CapProtection.check(
      "bad-token",
      "email-addresses.request-code",
    );
    expect(res?.status).toBe(400);
    expect(logs).toEqual([
      expectLog("email.submission.rejected", { reason: "cap_invalid" }),
    ]);
  });

  test("maps stream-slot rejection to its own event", async () => {
    capResult = false;
    const res = await CapProtection.check("bad-token", "api.stream-slot");
    expect(res?.status).toBe(400);
    expect(logs).toEqual([
      expectLog("stream.slot.rejected", { reason: "cap_invalid" }),
    ]);
  });

  test("owns Cap provider failure logging and its 502 response", async () => {
    capError = new AppError(ErrorCode.CAP_VERIFY_FAILED, {
      url: "http://cap/siteverify",
      cause: "TypeError",
    });
    const res = await CapProtection.check("cap-token", "api.rx-claims");
    expect(res?.status).toBe(502);
    expect(await res?.text()).toBe(t("failure.response.verification-failed"));
    expect(logs).toEqual([
      expectLog(
        "abuse.protection.failed",
        {
          operation: "api.rx-claims",
          provider: "cap",
          outcome: "failed_closed",
          err: "CAP_VERIFY_FAILED",
          code: "CAP_VERIFY_FAILED",
          url: "http://cap/siteverify",
          cause: "TypeError",
        },
        "error",
      ),
    ]);
  });

  test("does not translate unexpected failures", async () => {
    capError = new Error("unexpected");
    await expect(
      CapProtection.check("cap-token", "api.rx-claims"),
    ).rejects.toThrow("unexpected");
    expect(logs).toEqual([]);
  });
});
