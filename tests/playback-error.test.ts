import { describe, expect, test } from "bun:test";

import { messages } from "../src/lib/i18n/messages";
import { t } from "../src/lib/i18n/t";
import { playbackErrorKey } from "../src/lib/playback-error";

describe("playbackErrorKey", () => {
  test("addresses the stream capacity guidance", () => {
    expect(playbackErrorKey()).toBe("make-it-loud.error.stream-capacity");
    expect(t(playbackErrorKey())).toBe(
      messages.en["make-it-loud.error.stream-capacity"],
    );
    expect(t(playbackErrorKey(), "th")).toBe(
      messages.th["make-it-loud.error.stream-capacity"],
    );
  });
});
