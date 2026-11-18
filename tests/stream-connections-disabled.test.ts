import { describe, expect, mock, test } from "bun:test";

import { configWith } from "./mocks/config";
import { makeLogger } from "./mocks/log";

const { Logger } = makeLogger();
mock.module("../src/lib/config", () => ({ config: configWith() }));
mock.module("../src/lib/log", () => ({ Logger }));
mock.module("../src/lib/stream-fleet", () => ({
  liveStreamNodes: () => [],
  onStreamFleetChange: () => () => undefined,
  streamFleetReady: async () => undefined,
}));

const { GET } = await import("../src/pages/_api/api/stream-connections");

describe("GET /api/stream-connections with no live fleet", () => {
  test("streams a zero audience", async () => {
    const response = await GET(
      new Request("http://test/api/stream-connections", {
        signal: new AbortController().signal,
      }),
    );
    expect(response.status).toBe(200);
    const reader = response.body!.getReader();
    const initial = await reader.read();
    expect(new TextDecoder().decode(initial.value)).toBe(
      'data: {"value":0}\n\n',
    );
    await reader.cancel();
  });
});
