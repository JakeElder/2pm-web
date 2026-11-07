import { describe, expect, test } from "bun:test";

import {
  ANALYSER_FFT_SIZE,
  SpectrumAnalyser,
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
