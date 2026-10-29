import { SpanKind } from "@opentelemetry/api";
import { beforeEach, describe, expect, mock, test } from "bun:test";

import { AppError, ErrorCode } from "../src/lib/errors";
import { t } from "../src/lib/i18n/t";
import {
  handleRxClaimRequest,
  type RxClaimRequestDependencies,
} from "../src/lib/rx-claim-request";
import { memory } from "./tracing";

const CLAIM = { addr: "bc1qtest", proof: ["ab".repeat(32)] };
const SOURCE = {
  tellerUrl: "http://teller",
  rootsUrl: "https://roots",
  rootsPat: "roots-pat",
};

let capToken: unknown;
let capOperation: unknown;
let capResult: boolean;
let capError: unknown;
let protectionCalls: Request[];
let protectionResponse: Response | null;
let claimCalls: unknown[];
let claimError: unknown;
let logs: { name: string; fields: object }[];
let deps: RxClaimRequestDependencies;

mock.module("../src/lib/log", () => ({
  Logger: class {
    static debug(): void {}
    static info(): void {}
    static warn(): void {}
    static error(): void {}
    static abuseProtectionEvaluated(): void {}
    static abuseProtectionFailed(fields: object): void {
      logs.push({ name: "abuse.protection.failed", fields });
    }
    static event(name: string, fields: object): void {
      logs.push({ name, fields });
    }
  },
}));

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
  capResult = true;
  capError = undefined;
  protectionCalls = [];
  protectionResponse = null;
  claimCalls = [];
  claimError = undefined;
  logs = [];
  memory.reset();
  deps = {
    source: SOURCE,
    verifyCap: async (token, operation) => {
      capToken = token;
      capOperation = operation;
      if (capError) {
        throw capError;
      }
      return capResult;
    },
    protect: async (req) => {
      protectionCalls.push(req);
      return protectionResponse;
    },
    claim: async (source) => {
      claimCalls.push(source);
      if (claimError) {
        throw claimError;
      }
      return CLAIM;
    },
  };
});

describe("POST /api/rx-claims", () => {
  test("returns a verified claim after Cap and Arcjet", async () => {
    const res = await post({ capToken: "cap-token" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(CLAIM);
    expect(capToken).toBe("cap-token");
    expect(capOperation).toBe("api.rx-claims");
    expect(protectionCalls).toHaveLength(1);
    expect(claimCalls).toEqual([SOURCE]);
    expect(logs).toEqual([
      {
        name: "rx.claim.issued",
        fields: { proofDigests: CLAIM.proof.length },
      },
    ]);
    const span = memory
      .getFinishedSpans()
      .find((candidate) => candidate.name === "POST /api/rx-claims");
    expect(span).toBeDefined();
    expect(span?.kind).toBe(SpanKind.SERVER);
    expect(span?.attributes).toMatchObject({
      "http.request.method": "POST",
      "http.route": "/api/rx-claims",
      "http.response.status_code": 200,
    });
  });

  test("rejects malformed requests before provider work", async () => {
    expect((await post(null)).status).toBe(400);
    expect((await post({ capToken: "" })).status).toBe(400);
    expect((await post("not json")).status).toBe(400);
    expect(capToken).toBeUndefined();
    expect(protectionCalls).toHaveLength(0);
    expect(claimCalls).toHaveLength(0);
  });

  test("rejects an invalid Cap token before Arcjet or Teller", async () => {
    capResult = false;
    const res = await post({ capToken: "bad-token" });
    expect(res.status).toBe(400);
    expect(protectionCalls).toHaveLength(0);
    expect(claimCalls).toHaveLength(0);
    expect(logs).toEqual([
      { name: "rx.claim.rejected", fields: { reason: "cap_invalid" } },
    ]);
  });

  test("returns Arcjet denials without consuming a claim", async () => {
    protectionResponse = new Response(t("rx-claim.error.too-many-requests"), {
      status: 429,
    });
    const res = await post({});
    expect(res.status).toBe(429);
    expect(claimCalls).toHaveLength(0);
  });

  test("keeps claim operation on Cap provider failures", async () => {
    capError = new AppError(ErrorCode.CAP_VERIFY_FAILED, {
      operation: "api.rx-claims",
      url: "http://cap/siteverify",
      status: 502,
    });
    const res = await post({ capToken: "cap-token" });
    expect(res.status).toBe(502);
    expect(logs).toEqual([
      {
        name: "abuse.protection.failed",
        fields: {
          operation: "api.rx-claims",
          provider: "cap",
          outcome: "failed_closed",
          err: "CAP_VERIFY_FAILED",
          code: "CAP_VERIFY_FAILED",
          url: "http://cap/siteverify",
          status: 502,
        },
      },
    ]);
    expect(protectionCalls).toHaveLength(0);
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
      {
        name: "rx.claim.failed",
        fields: {
          err: "TELLER_CLAIM_FAILED",
          code: "TELLER_CLAIM_FAILED",
          url: "http://teller/claim",
          status: 500,
        },
      },
    ]);
  });
});
