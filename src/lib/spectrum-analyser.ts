import FFT from "fft.js";

export const ANALYSER_FFT_SIZE = 1024;
export const ANALYSER_HOP_SIZE = 512;

/** Levels below this snap to zero so consumers can settle to rest. */
const LEVEL_FLOOR = 0.001;

const SMOOTHING_PER_HOP = 0.31640625;

export class SpectrumAnalyser {
  private readonly fft = new FFT(ANALYSER_FFT_SIZE);
  private readonly transformed: number[];
  private readonly window = new Float32Array(ANALYSER_FFT_SIZE);
  private readonly input = new Float32Array(ANALYSER_FFT_SIZE);
  private readonly bins = new Uint8Array(ANALYSER_FFT_SIZE / 2);
  private readonly previousDecibels = new Float32Array(ANALYSER_FFT_SIZE / 2);
  private hasPrevious = false;

  constructor() {
    this.transformed = this.fft.createComplexArray();
    for (let index = 0; index < ANALYSER_FFT_SIZE; index++) {
      this.window[index] =
        0.42 -
        0.5 * Math.cos((2 * Math.PI * index) / ANALYSER_FFT_SIZE) +
        0.08 * Math.cos((4 * Math.PI * index) / ANALYSER_FFT_SIZE);
    }
  }

  /** The returned view is reused and overwritten by the next analysis. */
  analyze(frame: Float32Array): Uint8Array {
    for (let index = 0; index < ANALYSER_FFT_SIZE; index++) {
      this.input[index] = (frame[index] ?? 0) * this.window[index];
    }
    this.fft.realTransform(this.transformed, this.input);

    for (let index = 0; index < this.bins.length; index++) {
      const real = this.transformed[index * 2] ?? 0;
      const imaginary = this.transformed[index * 2 + 1] ?? 0;
      const magnitude =
        Math.sqrt(real * real + imaginary * imaginary) / ANALYSER_FFT_SIZE;
      let decibels = 20 * Math.log10(Math.max(magnitude, 1e-8));
      if (this.hasPrevious) {
        decibels =
          SMOOTHING_PER_HOP * this.previousDecibels[index] +
          (1 - SMOOTHING_PER_HOP) * decibels;
      }
      this.previousDecibels[index] = decibels;
      this.bins[index] = Math.min(
        255,
        Math.max(0, Math.floor(((decibels + 100) / 70) * 255)),
      );
    }
    this.hasPrevious = true;
    return this.bins;
  }
}

/** Maps FFT bins onto column targets with a power-curve band split. */
export const spectrumTargets = (
  spectrum: ArrayLike<number>,
  columns: number,
  targets = Array<number>(columns).fill(0),
) => {
  targets.fill(0);
  const usableBins = Math.floor(
    Math.pow(spectrum.length, (columns - 1) / columns),
  );

  for (let column = 0; column < columns; column++) {
    const from = Math.floor(Math.pow(usableBins, column / columns));
    const to = Math.max(
      Math.floor(Math.pow(usableBins, (column + 1) / columns)),
      from + 1,
    );
    let peak = 0;
    for (let index = from; index < to; index++) {
      const value = spectrum[index];
      if (typeof value === "number") {
        peak = Math.max(peak, value);
      }
    }
    targets[column] = Math.min(1, Math.max(0, (peak - 96) / 160));
  }
  return targets;
};

/** Blends fresh targets over decaying current levels, one value per column. */
export const spectrumLevels = (
  spectrum: ArrayLike<number>,
  current: number[],
  columns: number,
) => {
  const targets = spectrumTargets(spectrum, columns);
  return targets.map((target, column) => {
    const level = Math.max(target, (current[column] ?? 0) * 0.88);
    return level < LEVEL_FLOOR ? 0 : level;
  });
};
