import { beforeEach, describe, expect, mock, test } from "bun:test";

import type { EventName } from "../src/lib/events";

type Reason = "bot" | "email" | "other" | "rateLimit";
type Decision = ReturnType<typeof decision>;

const decision = ({
  denied = false,
  errored = false,
  reason = "other" as Reason,
} = {}) => {
  const ruleReason = {
    type:
      reason === "rateLimit"
        ? "RATE_LIMIT"
        : reason === "email"
          ? "EMAIL"
          : reason === "bot"
            ? "BOT"
            : undefined,
    isEmail: () => reason === "email",
    isRateLimit: () => reason === "rateLimit",
    max: 5,
    remaining: 4,
    reset: 600,
  };
  return {
    id: "req_test",
    isDenied: () => denied,
    isErrored: () => errored,
    reason: ruleReason,
    results: [
      {
        reason: ruleReason,
        state: "RUN",
        conclusion: denied ? "DENY" : "ALLOW",
      },
    ],
  };
};

const clientOptions: {
  key: string;
  proxies: string[];
  rules: unknown[];
}[] = [];
const protectCalls: {
  client: number;
  request: unknown;
  props: unknown;
}[] = [];
let submissionImpl: () => Promise<Decision>;
let verificationImpl: () => Promise<Decision>;
let logs: { name: EventName; payload: object }[];

mock.module("@arcjet/node", () => ({
  default: (options: (typeof clientOptions)[number]) => {
    const client = clientOptions.length;
    clientOptions.push(options);
    return {
      clientIpDetails: () => ({
        provenance: "trusted-proxy",
        verified: true,
      }),
      protect: async (request: unknown, props?: unknown) => {
        protectCalls.push({ client, request, props });
        return client === 0 ? submissionImpl() : verificationImpl();
      },
    };
  },
  protectSignup: (options: unknown) => ({ kind: "signup", options }),
  slidingWindow: (options: unknown) => ({ kind: "rateLimit", options }),
}));
mock.module("../src/lib/config", () => ({
  config: {
    ARCJET_KEY: "ajkey_test",
    ARCJET_MODE: "LIVE",
    ARCJET_PROXIES: "10.0.0.0/8, 192.168.0.0/16",
  },
}));
mock.module("../src/lib/log", () => ({
  Logger: class {
    static abuseProtectionEvaluated(payload: object): void {
      logs.push({ name: "abuse.protection.evaluated", payload });
    }
    static abuseProtectionFailed(payload: object): void {
      logs.push({ name: "abuse.protection.failed", payload });
    }
    static event(name: EventName, payload: object): void {
      logs.push({ name, payload });
    }
  },
}));

const { EmailProtection } = await import("../src/lib/email-protection");

const request = () =>
  new Request("http://test/email-addresses", {
    method: "POST",
    headers: {
      authorization: "Bearer secret",
      "content-type": "application/json",
      cookie: "2pm_session_id=secret",
      "x-forwarded-for": "203.0.113.10, 10.0.0.2",
    },
  });

describe("EmailProtection", () => {
  beforeEach(() => {
    protectCalls.length = 0;
    submissionImpl = () => Promise.resolve(decision());
    verificationImpl = () => Promise.resolve(decision());
    logs = [];
  });

  test("configures signup and verification POST limits", () => {
    expect(clientOptions).toHaveLength(2);
    expect(clientOptions[0].proxies).toEqual(["10.0.0.0/8", "192.168.0.0/16"]);
    expect(clientOptions[0].rules[0]).toEqual({
      kind: "signup",
      options: {
        email: {
          mode: "LIVE",
          deny: ["DISPOSABLE", "INVALID", "NO_MX_RECORDS"],
        },
        bots: { mode: "LIVE", allow: [] },
        rateLimit: {
          mode: "LIVE",
          characteristics: ["ip.src"],
          interval: 600,
          max: 5,
        },
      },
    });
    expect(clientOptions[1].rules[0]).toEqual({
      kind: "rateLimit",
      options: {
        mode: "LIVE",
        characteristics: ["ip.src"],
        interval: 600,
        max: 10,
      },
    });
  });

  test("passes the adapted request and address to signup protection", async () => {
    expect(
      await EmailProtection.checkSubmission(request(), "jake@2pm.io"),
    ).toBeNull();
    expect(protectCalls).toEqual([
      {
        client: 0,
        request: {
          headers: {
            "content-type": "application/json",
            "x-forwarded-for": "203.0.113.10, 10.0.0.2",
          },
          method: "POST",
          url: "http://test/email-addresses",
        },
        props: { email: "jake@2pm.io" },
      },
    ]);
    expect(logs).toEqual([
      {
        name: "abuse.protection.evaluated",
        payload: {
          operation: "email-addresses.request-code",
          provider: "arcjet",
          outcome: "allowed",
          decisionId: "req_test",
          rules: [{ type: "UNKNOWN", state: "RUN", conclusion: "ALLOW" }],
          rateLimit: undefined,
          ipProvenance: "trusted-proxy",
          ipVerified: true,
        },
      },
    ]);
  });

  test("includes rate-limit details and identifies dry-run evaluation", async () => {
    const dryRun = decision({ reason: "rateLimit" });
    dryRun.results[0].state = "DRY_RUN";
    submissionImpl = () => Promise.resolve(dryRun);
    expect(
      await EmailProtection.checkSubmission(request(), "jake@2pm.io"),
    ).toBeNull();
    expect(logs).toEqual([
      {
        name: "abuse.protection.evaluated",
        payload: {
          operation: "email-addresses.request-code",
          provider: "arcjet",
          outcome: "dry_run",
          decisionId: "req_test",
          rules: [
            { type: "RATE_LIMIT", state: "DRY_RUN", conclusion: "ALLOW" },
          ],
          rateLimit: { max: 5, remaining: 4, reset: 600 },
          ipProvenance: "trusted-proxy",
          ipVerified: true,
        },
      },
    ]);
  });

  test("maps signup denials without logging the address", async () => {
    const cases = [
      { reason: "rateLimit", status: 429, event: "arcjet_rate_limited" },
      { reason: "email", status: 400, event: "arcjet_email" },
      { reason: "bot", status: 403, event: "arcjet_bot" },
    ] as const;
    for (const item of cases) {
      submissionImpl = () =>
        Promise.resolve(decision({ denied: true, reason: item.reason }));
      const res = await EmailProtection.checkSubmission(
        request(),
        "jake@2pm.io",
      );
      expect(res?.status).toBe(item.status);
      expect(logs.at(-1)).toEqual({
        name: "email.submission.rejected",
        payload: { reason: item.event },
      });
    }
    expect(JSON.stringify(logs)).not.toContain("jake@2pm.io");
  });

  test("rate limits code verification before returning a result", async () => {
    verificationImpl = () =>
      Promise.resolve(decision({ denied: true, reason: "rateLimit" }));
    const res = await EmailProtection.checkVerification(request());
    expect(res?.status).toBe(429);
    expect(await res?.text()).toBe("too many requests");
    expect(protectCalls[0].client).toBe(1);
    expect(logs).toEqual([
      {
        name: "email.verification.rejected",
        payload: { reason: "arcjet_rate_limited" },
      },
    ]);
  });

  test("fails open and reports decision and transport errors", async () => {
    submissionImpl = () => Promise.resolve(decision({ errored: true }));
    expect(
      await EmailProtection.checkSubmission(request(), "jake@2pm.io"),
    ).toBeNull();
    verificationImpl = () => Promise.reject(new Error("unavailable"));
    expect(await EmailProtection.checkVerification(request())).toBeNull();
    expect(logs).toEqual([
      {
        name: "abuse.protection.failed",
        payload: {
          operation: "email-addresses.request-code",
          provider: "arcjet",
          outcome: "failed_open",
          err: "decision_error",
          decisionId: "req_test",
        },
      },
      {
        name: "abuse.protection.failed",
        payload: {
          operation: "email-addresses.verify-code",
          provider: "arcjet",
          outcome: "failed_open",
          err: "Error",
          decisionId: undefined,
        },
      },
    ]);
  });
});
