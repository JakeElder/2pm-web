import {
  createMemoryAdapter,
  createRuntimeConfig,
} from "@infra/runtime-config";
import { afterAll, describe, expect, mock, test } from "bun:test";

import { runtimeConfigKeys } from "../src/lib/runtime-config-keys";

const adapter = createMemoryAdapter();
const client = createRuntimeConfig({ adapter, keys: runtimeConfigKeys });
await client.start();

mock.module("../src/lib/runtime-config", () => ({ runtimeConfig: client }));

const { GET } = await import("../src/pages/_api/api/runtime-config");

afterAll(async () => {
  await client.close();
});

describe("GET /api/runtime-config", () => {
  test("streams the initial public value and subsequent changes", async () => {
    const abort = new AbortController();
    const response = GET(
      new Request("http://test/api/runtime-config", { signal: abort.signal }),
    );
    expect(response.headers.get("content-type")).toBe("text/event-stream");
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();

    const initial = await reader.read();
    expect(initial.done).toBe(false);
    expect(decoder.decode(initial.value)).toBe(
      'data: {"maintenance-mode":false,"mail-lane":"mailpace","delivery-confirmation":"webhook"}\n\n',
    );

    adapter.set("maintenance-mode", "true");
    const changed = await reader.read();
    expect(changed.done).toBe(false);
    expect(decoder.decode(changed.value)).toBe(
      'data: {"maintenance-mode":true,"mail-lane":"mailpace","delivery-confirmation":"webhook"}\n\n',
    );

    adapter.set("mail-lane", '"king"');
    const laneChanged = await reader.read();
    expect(laneChanged.done).toBe(false);
    expect(decoder.decode(laneChanged.value)).toBe(
      'data: {"maintenance-mode":true,"mail-lane":"king","delivery-confirmation":"webhook"}\n\n',
    );

    abort.abort();
    const closed = await reader.read();
    expect(closed.done).toBe(true);
  });
});
