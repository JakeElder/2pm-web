import { describe, expect, test } from "bun:test";

import {
  catchUpSentSample,
  decodeShouldWait,
  spectrumLevels,
  spectrumTargets,
} from "../src/components/client/DotEq";

describe("catchUpSentSample", () => {
  test("skips stale PCM without sending beyond the played position", () => {
    expect(catchUpSentSample(48_000, 48_000 * 60 + 0.9)).toBe(48_000 * 60);
  });

  test("preserves the existing two-second send-ahead", () => {
    expect(catchUpSentSample(48_000 * 3, 48_000)).toBe(48_000 * 3);
  });
});

describe("decodeShouldWait", () => {
  test("pauses decode while the document is hidden", () => {
    expect(decodeShouldWait(true, 0, 48_000)).toBe(true);
  });

  test("resumes decode below the read-ahead cap when visible", () => {
    expect(decodeShouldWait(false, 48_000, 48_000)).toBe(false);
  });

  test("retains the read-ahead cap when visible", () => {
    expect(decodeShouldWait(false, 48_000 * 41, 48_000)).toBe(true);
  });
});

describe("spectrumTargets", () => {
  test("reuses the supplied target buffer", () => {
    const targets = Array<number>(24).fill(1);
    const result = spectrumTargets(Array<number>(512).fill(0), 24, targets);

    expect(result).toBe(targets);
    expect(targets.every((level) => level === 0)).toBe(true);
  });
});

describe("spectrumLevels", () => {
  test("preserves the analyser band mapping and thresholds", () => {
    const spectrum = Array<number>(512).fill(0);
    spectrum[1] = 255;

    const levels = spectrumLevels(spectrum, Array(24).fill(0), 24);

    expect(levels[0]).toBeCloseTo(0.99375);
    expect(levels[23]).toBe(0);
  });

  test("decays the previous level when the spectrum falls", () => {
    const levels = spectrumLevels(
      Array(512).fill(0),
      [0.5, ...Array(23).fill(0)],
      24,
    );

    expect(levels[0]).toBeCloseTo(0.44);
  });
});
