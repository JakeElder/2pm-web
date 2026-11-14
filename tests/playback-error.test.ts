import { describe, expect, test } from "bun:test";

import { playbackErrorMessage } from "../src/lib/playback-error";

describe("playbackErrorMessage", () => {
  test("uses the capacity guidance", () => {
    expect(playbackErrorMessage()).toBe("stream at capacity. check back soon");
  });
});
