import { describe, expect, test } from "bun:test";

import { channelStreamUrl } from "../src/components/client/StreamChannel";

describe("channelStreamUrl", () => {
  test("selects each channel from the relay base URL", () => {
    expect(channelStreamUrl("https://stream.2pm.io/", "jungle")).toBe(
      "https://stream.2pm.io/jungle",
    );
    expect(channelStreamUrl("https://stream.2pm.io/", "classical")).toBe(
      "https://stream.2pm.io/classical",
    );
  });

  test("handles relative and absolute relay base URLs", () => {
    expect(channelStreamUrl("https://stream.2pm.io", "classical")).toBe(
      "https://stream.2pm.io/classical",
    );
    expect(channelStreamUrl("/api/stream", "jungle")).toBe(
      "/api/stream/jungle",
    );
  });
});
