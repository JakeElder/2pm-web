import { SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { beforeEach, describe, expect, mock, test } from "bun:test";

import { tracer } from "../src/lib/otel";
import { configWith } from "./mocks/config";
import { expectLog, makeLogger } from "./mocks/log";
import { memory, provider } from "./tracing";

type Policy = {
  mode: "off" | "dry-run" | "live";
  points: number;
  durationSeconds: number;
  blockDurationSeconds: number;
};
type Command = [string, ...unknown[]];
type TransactionRow = [unknown, unknown];

const defaults: Record<string, Policy> = {
  "rate-limit.email-addresses.request-code": {
    mode: "live",
    points: 10,
    durationSeconds: 600,
    blockDurationSeconds: 0,
  },
  "rate-limit.api.rx-claims": {
    mode: "live",
    points: 10,
    durationSeconds: 60,
    blockDurationSeconds: 0,
  },
  "rate-limit.hearts.click": {
    mode: "live",
    points: 10,
    durationSeconds: 60,
    blockDurationSeconds: 0,
  },
};

let values: Record<string, Policy>;
let transactionImpl: () => Promise<TransactionRow[] | null>;
let transactions: Command[][];
let setCalls: Command[];
let consumed: number;

const valkey = {
  multi() {
    const commands: Command[] = [];
    transactions.push(commands);
    const record = (command: Command) => {
      commands.push(command);
      return chain;
    };
    const chain = {
      incrby: (key: string, points: number) => record(["incrby", key, points]),
      pexpire: (key: string, milliseconds: number, flag: string) =>
        record(["pexpire", key, milliseconds, flag]),
      pttl: (key: string) => record(["pttl", key]),
      exec: () => transactionImpl(),
    };
    return chain;
  },
  set: async (...args: unknown[]) => {
    setCalls.push(["set", ...args]);
    return "OK";
  },
};

mock.module("../src/lib/config", () => ({ config: configWith() }));
mock.module("../src/lib/runtime-config", () => ({
  runtimeConfig: {
    get: (key?: string) => (key ? values[key] : values),
  },
}));
mock.module("../src/lib/valkey", () => ({ appValkey: () => valkey }));

const { Logger, logs } = makeLogger({ traceSpans: true });
mock.module("../src/lib/log", () => ({ Logger }));

const { RateLimitProtection } =
  await import("../src/lib/rate-limit-protection");

const request = (forwardedFor = "203.0.113.10, 10.0.0.2") =>
  new Request("http://test/email-addresses", {
    method: "POST",
    headers: forwardedFor ? { "x-forwarded-for": forwardedFor } : {},
  });

describe("RateLimitProtection", () => {
  beforeEach(() => {
    values = structuredClone(defaults);
    consumed = 0;
    transactionImpl = async () => {
      consumed += 1;
      return [
        [null, consumed],
        [null, 1],
        [null, 600_000],
      ];
    };
    transactions = [];
    setCalls = [];
    logs.length = 0;
    memory.reset();
  });

  test("consumes the left-most valid forwarded IP without Lua", async () => {
    expect(
      await RateLimitProtection.check(
        request(),
        "email-addresses.request-code",
      ),
    ).toBeNull();
    expect(transactions).toEqual([
      [
        [
          "incrby",
          "2pm-web:rate-limit:email-addresses.request-code:203.0.113.10",
          1,
        ],
        [
          "pexpire",
          "2pm-web:rate-limit:email-addresses.request-code:203.0.113.10",
          600_000,
          "NX",
        ],
        [
          "pttl",
          "2pm-web:rate-limit:email-addresses.request-code:203.0.113.10",
        ],
      ],
    ]);
    expect(logs).toEqual([
      expect.objectContaining(
        expectLog("abuse.protection.evaluated", {
          operation: "email-addresses.request-code",
          provider: "valkey",
          outcome: "allowed",
          rateLimit: { max: 10, remaining: 9, reset: 600 },
        }),
      ),
    ]);
  });

  test("returns 429 and Retry-After without exposing the IP", async () => {
    consumed = 10;
    transactionImpl = async () => [
      [null, 11],
      [null, 0],
      [null, 17_000],
    ];
    const res = await RateLimitProtection.check(
      request(),
      "email-addresses.request-code",
    );
    expect(res?.status).toBe(429);
    expect(res?.headers.get("Retry-After")).toBe("17");
    expect(await res?.text()).toBe("too many requests");
    expect(logs).toEqual([
      expect.objectContaining(
        expectLog("email.submission.rejected", { reason: "rate_limited" }),
      ),
    ]);
    expect(JSON.stringify(logs)).not.toContain("203.0.113.10");
    await provider.forceFlush();
    expect(
      JSON.stringify(memory.getFinishedSpans().map((span) => span.attributes)),
    ).not.toContain("203.0.113.10");
  });

  test("maps claim and heart rejections to their route events", async () => {
    consumed = 10;
    expect(
      (await RateLimitProtection.check(request(), "api.rx-claims"))?.status,
    ).toBe(429);
    expect(
      (await RateLimitProtection.check(request(), "hearts.click"))?.status,
    ).toBe(429);
    expect(logs.map((entry) => entry.fields)).toEqual([
      expectLog("rx.claim.rejected", { reason: "rate_limited" }).fields,
      expectLog("hearts.click.rejected", { reason: "rate_limited" }).fields,
    ]);
  });

  test("off bypasses IP resolution and consumption", async () => {
    values["rate-limit.hearts.click"]!.mode = "off";
    expect(
      await RateLimitProtection.check(request(""), "hearts.click"),
    ).toBeNull();
    expect(transactions).toHaveLength(0);
    expect(logs).toHaveLength(0);
  });

  test("dry-run reports a rejection but allows the request", async () => {
    values["rate-limit.api.rx-claims"]!.mode = "dry-run";
    transactionImpl = async () => [
      [null, 11],
      [null, 0],
      [null, 60_000],
    ];
    expect(
      await RateLimitProtection.check(request(), "api.rx-claims"),
    ).toBeNull();
    expect(logs).toEqual([
      expect.objectContaining(
        expectLog("abuse.protection.evaluated", {
          operation: "api.rx-claims",
          provider: "valkey",
          outcome: "dry_run",
          rateLimit: { max: 10, remaining: 0, reset: 60 },
        }),
      ),
    ]);
  });

  test("applies runtime policy changes to the next request", async () => {
    const check = () =>
      RateLimitProtection.check(request(), "email-addresses.request-code");
    expect(await check()).toBeNull();
    values["rate-limit.email-addresses.request-code"]!.points = 1;
    expect((await check())?.status).toBe(429);
    expect(transactions).toHaveLength(2);
  });

  test("sets a hard block only when the limit is first crossed", async () => {
    const policy = values["rate-limit.email-addresses.request-code"]!;
    policy.points = 1;
    policy.blockDurationSeconds = 60;
    consumed = 1;
    transactionImpl = async () => [
      [null, 2],
      [null, 0],
      [null, 600_000],
    ];
    const res = await RateLimitProtection.check(
      request(),
      "email-addresses.request-code",
    );
    expect(res?.status).toBe(429);
    expect(res?.headers.get("Retry-After")).toBe("60");
    expect(setCalls).toEqual([
      [
        "set",
        "2pm-web:rate-limit:email-addresses.request-code:203.0.113.10",
        2,
        "PX",
        60_000,
      ],
    ]);
  });

  test("fails open for missing or invalid client IPs", async () => {
    for (const forwardedFor of ["", "not-an-ip, 203.0.113.10"]) {
      expect(
        await RateLimitProtection.check(
          request(forwardedFor),
          "email-addresses.request-code",
        ),
      ).toBeNull();
    }
    expect(transactions).toHaveLength(0);
    expect(logs.map((entry) => entry.fields)).toEqual(
      Array(2).fill(
        expectLog("abuse.protection.failed", {
          operation: "email-addresses.request-code",
          provider: "valkey",
          outcome: "failed_open",
          err: "client_ip_missing",
        }).fields,
      ),
    );
  });

  test("fails open on store errors", async () => {
    transactionImpl = () => Promise.reject(new Error("valkey unavailable"));
    expect(
      await RateLimitProtection.check(request(), "api.rx-claims"),
    ).toBeNull();
    expect(logs).toEqual([
      expect.objectContaining(
        expectLog("abuse.protection.failed", {
          operation: "api.rx-claims",
          provider: "valkey",
          outcome: "failed_open",
          err: "Error",
        }),
      ),
    ]);
  });

  test("creates a child span with policy and result metadata", async () => {
    await tracer.startActiveSpan(
      "email-addresses.request-code",
      async (parent) => {
        await RateLimitProtection.check(
          request(),
          "email-addresses.request-code",
        );
        parent.end();
      },
    );
    await provider.forceFlush();
    const spans = memory.getFinishedSpans();
    const parent = spans.find(
      (span) => span.name === "email-addresses.request-code",
    );
    const limit = spans.find((span) => span.name === "rate_limit.consume");
    expect(limit?.kind).toBe(SpanKind.CLIENT);
    expect(limit?.parentSpanContext?.spanId).toBe(parent?.spanContext().spanId);
    expect(limit?.attributes).toMatchObject({
      "abuse.protection.operation": "email-addresses.request-code",
      "abuse.protection.provider": "valkey",
      "abuse.protection.outcome": "allowed",
      "rate_limit.mode": "live",
      "rate_limit.points": 10,
      "rate_limit.duration_seconds": 600,
      "rate_limit.remaining_points": 9,
      "rate_limit.ms_before_next": 600_000,
    });
    expect(limit?.status.code).toBe(SpanStatusCode.UNSET);
  });
});
