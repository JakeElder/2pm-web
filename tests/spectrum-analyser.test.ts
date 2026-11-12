import { describe, expect, test } from "bun:test";

import {
  ANALYSER_FFT_SIZE,
  SpectrumAnalyser,
  spectrumLevels,
  spectrumTargets,
} from "../src/lib/spectrum-analyser";

describe("SpectrumAnalyser", () => {
  test("produces byte-frequency data at the input tone", () => {
    const analyser = new SpectrumAnalyser();
    const frame = new Float32Array(ANALYSER_FFT_SIZE);
    for (let index = 0; index < frame.length; index++) {
      frame[index] = Math.sin((2 * Math.PI * 32 * index) / frame.length) * 0.5;
    }

    const bins = analyser.analyze(frame);

    expect(bins).toHaveLength(512);
    expect(bins[32]).toBeGreaterThan(200);
    expect(bins[256]).toBe(0);
  });

  test("smooths a quieter tone instead of jumping straight to its level", () => {
    const analyser = new SpectrumAnalyser();
    const tone = new Float32Array(ANALYSER_FFT_SIZE);
    for (let index = 0; index < tone.length; index++) {
      tone[index] = Math.sin((2 * Math.PI * 32 * index) / tone.length) * 0.5;
    }
    const active = analyser.analyze(tone)[32];
    const quieter = analyser.analyze(tone.map((sample) => sample * 0.001))[32];

    expect(quieter).toBeGreaterThan(0);
    expect(quieter).toBeLessThan(active);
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

  test("snaps decayed levels below the floor to exactly zero", () => {
    const levels = spectrumLevels(
      Array(512).fill(0),
      [0.0005, ...Array(23).fill(0)],
      24,
    );

    expect(levels[0]).toBe(0);
  });
});
