import { describe, expect, test } from "bun:test";

import {
  clockTargetSamples,
  downmixToMono,
  levelsToLit,
} from "../src/lib/stream-session";

describe("downmixToMono", () => {
  test("averages channels sample by sample", () => {
    const mono = downmixToMono([
      new Float32Array([1, -1, 0.5]),
      new Float32Array([0.5, 1, -0.5]),
    ]);

    expect(Array.from(mono)).toEqual([0.75, 0, 0]);
  });

  test("returns an empty buffer without channels", () => {
    expect(downmixToMono([])).toHaveLength(0);
  });
});

describe("clockTargetSamples", () => {
  test("converts elapsed wall-clock time to samples", () => {
    expect(clockTargetSamples(1000, 48_000)).toBe(48_000);
    expect(clockTargetSamples(500, 44_100)).toBe(22_050);
  });
});

describe("levelsToLit", () => {
  test("rounds each level to lit rows", () => {
    expect(levelsToLit([0.5, 0.09, 1, 0], 11)).toEqual([6, 1, 11, 0]);
  });
});
