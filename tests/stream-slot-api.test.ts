import { beforeEach, describe, expect, mock, test } from "bun:test";

import { CAP_TOKEN_MAX_LENGTH } from "../src/lib/schemas";

let capResponse: Response | null;
let capCalls: { token: unknown; operation: string }[];
let readyCalls: number;
let host: string | undefined;

mock.module("../src/lib/failure", () => ({
  withServerBoundary: (
    _name: string,
    _req: Request,
    work: () => Promise<Response>,
  ) => work(),
}));
mock.module("../src/lib/cap-protection", () => ({
  CapProtection: {
    check: async (token: unknown, operation: string) => {
      capCalls.push({ token, operation });
      return capResponse;
    },
  },
}));
mock.module("../src/lib/stream-fleet", () => ({
  streamFleetReady: async () => {
    readyCalls += 1;
  },
  selectStreamHost: () => host,
}));

const { GET } = await import("../src/pages/_api/api/stream-slot");

const request = (token?: string) =>
  new Request("http://test/api/stream-slot", {
    headers: token ? { "x-cap-token": token } : undefined,
  });

beforeEach(() => {
  capResponse = null;
  capCalls = [];
  readyCalls = 0;
  host = "https://s0.stream.stage.2pm.io";
});

describe("GET /api/stream-slot", () => {
  test("verifies Cap before selecting a stream", async () => {
    const response = await GET(request("cap-token"));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ url: host });
    expect(capCalls).toEqual([
      { token: "cap-token", operation: "api.stream-slot" },
    ]);
    expect(readyCalls).toBe(1);
  });

  test("passes a missing token to the explicit development-mode check", async () => {
    const response = await GET(request());
    expect(response.status).toBe(200);
    expect(capCalls).toEqual([{ token: null, operation: "api.stream-slot" }]);
  });

  test("returns a Cap rejection without fleet work", async () => {
    capResponse = new Response("cap verification failed", { status: 400 });
    const response = await GET(request("bad-token"));
    expect(response.status).toBe(400);
    expect(readyCalls).toBe(0);
  });

  test("rejects an oversized token before provider or fleet work", async () => {
    const response = await GET(request("x".repeat(CAP_TOKEN_MAX_LENGTH + 1)));
    expect(response.status).toBe(400);
    expect(capCalls).toEqual([]);
    expect(readyCalls).toBe(0);
  });

  test("returns 503 after valid protection when the fleet has no headroom", async () => {
    host = undefined;
    const response = await GET(request("cap-token"));
    expect(response.status).toBe(503);
    expect(readyCalls).toBe(1);
  });
});
