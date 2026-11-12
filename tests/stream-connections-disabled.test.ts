import { describe, expect, mock, test } from "bun:test";

import { makeLogger } from "./mocks/log";

const { Logger } = makeLogger();

mock.module("../src/lib/log", () => ({ Logger }));
mock.module("../src/lib/kv", () => ({
  kv: { watch: () => ({ unwatch: async () => {} }), close: async () => {} },
  kvEnabled: () => false,
  kvReady: () => false,
  kvSnapshot: () => undefined,
}));

const { GET } = await import("../src/pages/_api/api/stream-connections");

describe("GET /api/stream-connections disabled", () => {
  test("returns 503 when the DSN is unset", async () => {
    const response = await GET(
      new Request("http://test/api/stream-connections", {
        signal: new AbortController().signal,
      }),
    );
    expect(response.status).toBe(503);
  });
});
