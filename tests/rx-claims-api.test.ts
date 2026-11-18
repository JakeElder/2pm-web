import { SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { beforeEach, describe, expect, mock, test } from "bun:test";

import { AppError, ErrorCode } from "../src/lib/errors";
import { t } from "../src/lib/i18n/t";
import type { RxClaimRequestDependencies } from "../src/lib/rx-claim-request";
import { configWith } from "./mocks/config";
import { expectLog, makeLogger } from "./mocks/log";
import { memory } from "./tracing";

const CLAIM = { addr: "bc1qtest", proof: ["ab".repeat(32)] };
const SOURCE = {
  tellerUrl: "http://teller",
  rootsUrl: "https://roots",
  rootsPat: "roots-pat",
};

let capToken: unknown;
let capOperation: unknown;
let capResponse: Response | null;
let protectionCalls: Request[];
let protectionResponse: Response | null;
let claimCalls: unknown[];
let claimError: unknown;
let callOrder: string[];
let deps: RxClaimRequestDependencies;

const { Logger, logs } = makeLogger();

mock.module("../src/lib/config", () => ({ config: configWith() }));
mock.module("../src/lib/log", () => ({ Logger }));

const { handleRxClaimRequest } = await import("../src/lib/rx-claim-request");

const post = (body: unknown) =>
  handleRxClaimRequest(
    new Request("http://test/api/rx-claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    deps,
  );

beforeEach(() => {
  capToken = undefined;
  capOperation = undefined;
  capResponse = null;
  protectionCalls = [];
  protectionResponse = null;
  claimCalls = [];
  claimError = undefined;
  callOrder = [];
  logs.length = 0;
  memory.reset();
  deps = {
    source: SOURCE,
    checkCap: async (token, operation) => {
      callOrder.push("cap");
      capToken = token;
      capOperation = operation;
      return capResponse;
    },
    protect: async (req) => {
      callOrder.push("rateLimit");
      protectionCalls.push(req);
      return protectionResponse;
    },
    claim: async (source) => {
      callOrder.push("claim");
      claimCalls.push(source);
      if (claimError) {
        throw claimError;
      }
      return CLAIM;
    },
  };
});

describe("POST /api/rx-claims", () => {
  test("returns a verified claim after Cap and rate limiting", async () => {
    const res = await post({ capToken: "cap-token" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(CLAIM);
    expect(capToken).toBe("cap-token");
    expect(capOperation).toBe("api.rx-claims");
    expect(protectionCalls).toHaveLength(1);
    expect(claimCalls).toEqual([SOURCE]);
    expect(callOrder).toEqual(["cap", "rateLimit", "claim"]);
    expect(logs).toEqual([
      expectLog("rx.claim.issued", { proofDigests: CLAIM.proof.length }),
    ]);
    const spans = memory.getFinishedSpans();
    const server = spans.find(
      (candidate) => candidate.name === "POST /api/rx-claims",
    );
    const operation = spans.find(
      (candidate) => candidate.name === "api.rx-claims",
    );
    const issue = spans.find(
      (candidate) => candidate.name === "rx.claim.issue",
    );
    expect(server).toBeDefined();
    expect(server?.kind).toBe(SpanKind.SERVER);
    expect(server?.attributes).toMatchObject({
      "http.request.method": "POST",
      "http.route": "/api/rx-claims",
      "http.response.status_code": 200,
    });
    expect(operation?.parentSpanContext?.spanId).toBe(
      server?.spanContext().spanId,
    );
    expect(issue?.parentSpanContext?.spanId).toBe(
      operation?.spanContext().spanId,
    );
  });

  test("rejects malformed requests before provider work", async () => {
    expect((await post(null)).status).toBe(400);
    expect((await post({ capToken: "" })).status).toBe(400);
    expect((await post("not json")).status).toBe(400);
    expect(capToken).toBeUndefined();
    expect(callOrder).toEqual([]);
    expect(protectionCalls).toHaveLength(0);
    expect(claimCalls).toHaveLength(0);
  });

  test("returns a Cap rejection before rate limiting or Teller", async () => {
    capResponse = new Response(t("failure.response.cap-verification-failed"), {
      status: 400,
    });
    const res = await post({ capToken: "bad-token" });
    expect(res.status).toBe(400);
    expect(protectionCalls).toHaveLength(0);
    expect(claimCalls).toHaveLength(0);
    expect(callOrder).toEqual(["cap"]);
    expect(logs).toEqual([]);
  });

  test("marks a Cap gate 502 on the operation and server spans", async () => {
    capResponse = new Response(t("failure.response.verification-failed"), {
      status: 502,
    });
    const res = await post({ capToken: "cap-token" });
    expect(res.status).toBe(502);
    const spans = memory.getFinishedSpans();
    const server = spans.find(
      (candidate) => candidate.name === "POST /api/rx-claims",
    );
    const operation = spans.find(
      (candidate) => candidate.name === "api.rx-claims",
    );
    expect(server?.status.code).toBe(SpanStatusCode.ERROR);
    expect(operation?.status.code).toBe(SpanStatusCode.ERROR);
    expect(protectionCalls).toHaveLength(0);
    expect(claimCalls).toHaveLength(0);
  });

  test("returns rate-limit denials without consuming a claim", async () => {
    protectionResponse = new Response(t("rx-claim.error.too-many-requests"), {
      status: 429,
    });
    const res = await post({});
    expect(res.status).toBe(429);
    expect(callOrder).toEqual(["cap", "rateLimit"]);
    expect(claimCalls).toHaveLength(0);
  });

  test("maps Teller failures to the registered 502", async () => {
    claimError = new AppError(ErrorCode.TELLER_CLAIM_FAILED, {
      url: "http://teller/claim",
      status: 500,
    });
    const res = await post({});
    expect(res.status).toBe(502);
    expect(await res.text()).toBe(t("home.error.claim-failed"));
    expect(logs).toEqual([
      expectLog("rx.claim.failed", {
        err: "TELLER_CLAIM_FAILED",
        code: "TELLER_CLAIM_FAILED",
        url: "http://teller/claim",
        status: 500,
      }),
    ]);
  });
});
