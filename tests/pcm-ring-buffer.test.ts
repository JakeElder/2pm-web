import { describe, expect, test } from "bun:test";

import { PCMRingBuffer } from "../src/lib/pcm-ring-buffer";

describe("PCMRingBuffer", () => {
  test("reads samples across the wrap boundary", () => {
    const ring = new PCMRingBuffer(4);
    ring.write(new Float32Array([1, 2, 3]));
    ring.write(new Float32Array([4, 5]));

    expect(ring.writeIndex).toBe(5);
    expect([...ring.read(2, 3)]).toEqual([3, 4, 5]);
  });

  test("rejects ranges that are not buffered", () => {
    const ring = new PCMRingBuffer(2);
    ring.write(new Float32Array([1, 2]));
    ring.write(new Float32Array([3]));

    expect(() => ring.read(0, 1)).toThrow("no longer buffered");
    expect(() => ring.read(3, 1)).toThrow("no longer buffered");
    expect(() => ring.at(0)).toThrow("no longer buffered");
    expect(ring.at(2)).toBe(3);
  });

  test("rejects fractional sample ranges", () => {
    const ring = new PCMRingBuffer(4);
    ring.write(new Float32Array([1, 2, 3]));

    expect(() => ring.read(0.5, 1)).toThrow("no longer buffered");
    expect(() => ring.read(0, 1.5)).toThrow("no longer buffered");
    expect(() => ring.at(1.5)).toThrow("no longer buffered");
  });
});
