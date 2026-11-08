import { describe, expect, test } from "bun:test";

import {
  COUNTER_TRANSITION_MS,
  formatCounter,
} from "../src/components/ui/GetInvolved/GetInvolvedSection";
import { configWith } from "./mocks/config";

describe("formatCounter", () => {
  test("groups digits with commas", () => {
    expect(formatCounter(0)).toBe("0");
    expect(formatCounter(999)).toBe("999");
    expect(formatCounter(1000)).toBe("1,000");
    expect(formatCounter(1245132)).toBe("1,245,132");
  });
});

describe("counter transition timing", () => {
  test("completes inside the counter poll interval", () => {
    // The mock config mirrors the COUNTER_POLL_INTERVAL default; a leave
    // must settle before the next value can arrive or layers overlap.
    expect(COUNTER_TRANSITION_MS).toBeLessThan(
      configWith().COUNTER_POLL_INTERVAL as number,
    );
  });
});
