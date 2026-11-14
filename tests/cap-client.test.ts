import { describe, expect, mock, test } from "bun:test";

let solves = 0;

mock.module("cap-widget", () => ({
  default: class {
    async solve() {
      solves += 1;
      return { token: `token-${solves}` };
    }
  },
}));

Object.assign(globalThis, { window: {} });

const { consumeCapToken, primeCap } =
  await import("../src/components/client/cap");

describe("client Cap token preparation", () => {
  test("primes once and prepares a fresh token after each consumption", async () => {
    const endpoint = "https://cap.test/site/";

    primeCap(endpoint);
    primeCap(endpoint);

    expect(await consumeCapToken(endpoint)).toBe("token-1");
    expect(await consumeCapToken(endpoint)).toBe("token-2");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(solves).toBe(3);
  });
});
