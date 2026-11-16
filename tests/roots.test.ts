import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";

import { ErrorCode } from "../src/lib/errors";
import { RootsCache } from "../src/lib/roots";

const URL = "https://test/roots.json";
const PAT = "test-pat";

const ROOTS = ["ab".repeat(32), "cd".repeat(32)];
const good = () =>
  new Response(JSON.stringify(ROOTS), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

let calls: { url: unknown; init: RequestInit | undefined }[];
const realNow = Date.now;
const realFetch = global.fetch;
let fakeNow: number;

afterAll(() => {
  Date.now = realNow;
  global.fetch = realFetch;
});

beforeEach(() => {
  calls = [];
  fakeNow = realNow();
  Date.now = () => fakeNow;
  RootsCache.clear();
  global.fetch = mock((url: unknown, init?: RequestInit) => {
    calls.push({ url, init });
    return Promise.resolve(good());
  }) as unknown as typeof fetch;
});

describe("RootsCache.get", () => {
  test("fetches and decodes roots", async () => {
    expect(await RootsCache.get(URL, PAT)).toEqual(ROOTS);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe(URL);
    const headers = calls[0]!.init?.headers as Record<string, string>;
    expect(headers.authorization).toBe(`Bearer ${PAT}`);
    expect(headers.accept).toBe("application/vnd.github.raw+json");
    expect(calls[0]!.init?.signal).toBeInstanceOf(AbortSignal);
  });

  test("serves the cache within the TTL", async () => {
    await RootsCache.get(URL, PAT);
    fakeNow += 59_000;
    expect(await RootsCache.get(URL, PAT)).toEqual(ROOTS);
    expect(calls).toHaveLength(1);
  });

  test("refetches after the TTL", async () => {
    await RootsCache.get(URL, PAT);
    fakeNow += 61_000;
    expect(await RootsCache.get(URL, PAT)).toEqual(ROOTS);
    expect(calls).toHaveLength(2);
  });

  test("coalesces concurrent refreshes", async () => {
    const [a, b] = await Promise.all([
      RootsCache.get(URL, PAT),
      RootsCache.get(URL, PAT),
    ]);
    expect(a).toEqual(ROOTS);
    expect(b).toEqual(ROOTS);
    expect(calls).toHaveLength(1);
  });

  test("throws on a non-ok status", async () => {
    global.fetch = mock(() =>
      Promise.resolve(new Response("nope", { status: 403 })),
    ) as unknown as typeof fetch;
    await expect(RootsCache.get(URL, PAT)).rejects.toMatchObject({
      code: ErrorCode.ROOTS_FETCH_FAILED,
      context: { status: 403 },
    });
  });

  test("throws on a bad body shape", async () => {
    global.fetch = mock(() =>
      Promise.resolve(
        new Response(JSON.stringify(["not-hex"]), { status: 200 }),
      ),
    ) as unknown as typeof fetch;
    await expect(RootsCache.get(URL, PAT)).rejects.toThrow();
  });

  test("a rejection is not cached - the next call retries", async () => {
    let ok = false;
    global.fetch = mock((url: unknown, init?: RequestInit) => {
      calls.push({ url, init });
      return ok
        ? Promise.resolve(good())
        : Promise.resolve(new Response("boom", { status: 500 }));
    }) as unknown as typeof fetch;
    await expect(RootsCache.get(URL, PAT)).rejects.toMatchObject({
      code: ErrorCode.ROOTS_FETCH_FAILED,
      context: { status: 500 },
    });
    ok = true;
    expect(await RootsCache.get(URL, PAT)).toEqual(ROOTS);
    expect(calls).toHaveLength(2);
  });
});
