import { beforeEach, describe, expect, mock, test } from "bun:test";

let solves = 0;
let failNextSolve = false;

mock.module("cap-widget", () => ({
  default: class {
    async solve() {
      solves += 1;
      if (failNextSolve) {
        failNextSolve = false;
        throw new Error("provider unavailable");
      }
      return { token: `token-${solves}` };
    }
  },
}));

Object.assign(globalThis, { window: {} });

const { consumeCapToken } = await import("../src/components/client/cap");

describe("client Cap token preparation", () => {
  beforeEach(() => {
    solves = 0;
    failNextSolve = false;
  });

  test("solves on demand without retaining a replacement", async () => {
    const endpoint = "https://cap.test/site/";

    expect(solves).toBe(0);
    expect(await consumeCapToken(endpoint)).toBe("token-1");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(solves).toBe(1);
  });

  test("does not replay a consumed token after an idle period", async () => {
    const endpoint = "https://cap.test/site/";

    expect(await consumeCapToken(endpoint)).toBe("token-1");
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(await consumeCapToken(endpoint)).toBe("token-2");
    expect(solves).toBe(2);
  });

  test("provider failure does not poison the next request", async () => {
    const endpoint = "https://cap.test/site/";
    failNextSolve = true;

    expect(await consumeCapToken(endpoint)).toBeUndefined();
    expect(await consumeCapToken(endpoint)).toBe("token-2");
    expect(solves).toBe(2);
  });

  test("disabled Cap does not start a solve", async () => {
    expect(await consumeCapToken()).toBeUndefined();
    expect(solves).toBe(0);
  });
});
