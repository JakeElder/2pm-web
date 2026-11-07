export class PCMRingBuffer {
  private readonly samples: Float32Array;
  private written = 0;

  constructor(capacity: number) {
    this.samples = new Float32Array(capacity);
  }

  get writeIndex() {
    return this.written;
  }

  write(samples: Float32Array) {
    if (samples.length > this.samples.length) {
      throw new Error("PCM chunk exceeds ring capacity");
    }
    for (let index = 0; index < samples.length; index++) {
      this.samples[(this.written + index) % this.samples.length] =
        samples[index];
    }
    this.written += samples.length;
  }

  read(start: number, count: number): Float32Array {
    if (
      !Number.isInteger(start) ||
      !Number.isInteger(count) ||
      start < 0 ||
      count < 0 ||
      start + count > this.written ||
      start < this.written - this.samples.length
    ) {
      throw new Error("PCM range is no longer buffered");
    }
    const result = new Float32Array(count);
    for (let index = 0; index < count; index++) {
      result[index] = this.samples[(start + index) % this.samples.length];
    }
    return result;
  }

  at(index: number): number {
    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index >= this.written ||
      index < this.written - this.samples.length
    ) {
      throw new Error("PCM sample is no longer buffered");
    }
    return this.samples[index % this.samples.length];
  }
}
