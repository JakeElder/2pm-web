import { describe, expect, test } from "bun:test";

import {
  COUNTER_COMMA_MOUNT,
  COUNTER_NUMBER_MOUNT,
  COUNTER_REEL_DIGITS,
  COUNTER_REEL_ROW_HEIGHT,
  COUNTER_REEL_ROWS,
  COUNTER_TRANSITION_MS,
  formatCounter,
  forwardReelTarget,
  initialReelPosition,
  isSpawningCounterElement,
  rebaseReelPosition,
  reelTransform,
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

describe("counter reel strip", () => {
  test("repeats three full 9-0 padlock-wheel cycles", () => {
    expect(COUNTER_REEL_DIGITS).toBe("9876543210".repeat(3));
    expect(COUNTER_REEL_DIGITS).toHaveLength(COUNTER_REEL_ROWS);
  });

  test("rests in the middle cycle on the digit it shows", () => {
    for (let digit = 0; digit <= 9; digit++) {
      const position = initialReelPosition(digit);
      expect(position).toBe(10 + (9 - digit));
      expect(Number(COUNTER_REEL_DIGITS[position])).toBe(digit);
    }
  });
});

describe("forwardReelTarget", () => {
  test("ordinary increments move exactly one row down the wheel", () => {
    expect(forwardReelTarget(initialReelPosition(0), 1)).toBe(18); // 19 -> 18
    expect(forwardReelTarget(initialReelPosition(5), 6)).toBe(13); // 14 -> 13
  });

  test("a digit jump moves exactly its numeric delta in rows", () => {
    // 5 -> 8 is +3: three adjacent rows, not a sweep of the cycle
    expect(forwardReelTarget(initialReelPosition(5), 8)).toBe(11);
  });

  test("9 -> 0 is exactly one adjacent row, never a cycle sweep", () => {
    const from = initialReelPosition(9);
    expect(from).toBe(10);
    expect(forwardReelTarget(from, 0)).toBe(9);
    expect(Number(COUNTER_REEL_DIGITS[9])).toBe(0);
    // mid-flight: still the adjacent row, plus only the un-traveled fraction
    expect(forwardReelTarget(10.4, 0)).toBe(9);
  });

  test("targets are always lower rows showing the digit inside the strip", () => {
    for (let position = 10; position < 20; position += 0.5) {
      for (let digit = 0; digit <= 9; digit++) {
        const target = forwardReelTarget(position, digit);
        expect(target).toBeLessThan(position);
        expect(target).toBeGreaterThanOrEqual(0);
        expect(Number(COUNTER_REEL_DIGITS[target])).toBe(digit);
        // an integer rest position showing this same digit is the
        // full-cycle lap case below, not a real update
        const unchanged =
          Number.isInteger(position) &&
          COUNTER_REEL_DIGITS[position] === String(digit);
        if (!unchanged) {
          // at most one cycle of pending travel, remainder coalescing in
          expect(position - target).toBeLessThan(10);
        }
      }
    }
  });

  test("an unchanged digit would lap a full cycle; callers skip it", () => {
    const rest = initialReelPosition(4);
    expect(forwardReelTarget(rest, 4)).toBe(rest - 10);
    expect(Number(COUNTER_REEL_DIGITS[rest - 10])).toBe(4);
  });

  test("advancing the wheel moves the track transform down (+y)", () => {
    // the old glyph exits downward: strip y rises as the position falls
    const yOf = (position: number) =>
      Number(reelTransform(position).match(/(-?[\d.]+)/)![1]);
    const from = initialReelPosition(9);
    const to = forwardReelTarget(from, 0);
    expect(yOf(to)).toBeGreaterThan(yOf(from));
    expect(yOf(to) - yOf(from)).toBe(COUNTER_REEL_ROW_HEIGHT);
  });
});

describe("rebaseReelPosition", () => {
  test("shifts the bottom cycle up one, same visible row", () => {
    for (let position = 0; position < 10; position += 0.25) {
      const rebased = rebaseReelPosition(position);
      expect(rebased).toBe(position + 10);
      expect(COUNTER_REEL_DIGITS[Math.floor(rebased)]).toBe(
        COUNTER_REEL_DIGITS[Math.floor(position)],
      );
    }
  });

  test("leaves the rest band in place", () => {
    for (let position = 10; position < 30; position += 0.25) {
      expect(rebaseReelPosition(position)).toBe(position);
    }
  });
});

describe("reel update sequence", () => {
  // Drive the update the component performs: the spring moves partway
  // toward its target, the live position rebases, and the new target is the
  // nearest lower row showing the new digit. Progress 0 models updates
  // arriving faster than the spring settles.
  const step = (
    state: { position: number; target: number },
    digit: number,
    progress: number,
  ) => {
    const moved = state.position + (state.target - state.position) * progress;
    const position = rebaseReelPosition(moved);
    return { position, target: forwardReelTarget(position, digit) };
  };

  test("rapid and interrupted updates stay bounded, downward, on the digit", () => {
    let state = {
      position: initialReelPosition(9),
      target: initialReelPosition(9),
    };
    const digits = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 1, 2, 3];
    const progress = [0, 0, 0.2, 1, 0.5, 0, 0.9, 0.1, 1, 0.3, 0, 0.6, 0, 1];
    digits.forEach((digit, index) => {
      state = step(state, digit, progress[index] ?? 0);
      // rebase always returns the live position to the rest band
      expect(state.position).toBeGreaterThanOrEqual(10);
      expect(state.position).toBeLessThan(20);
      expect(state.target).toBeLessThan(state.position);
      expect(state.target).toBeGreaterThanOrEqual(0);
      expect(Number(COUNTER_REEL_DIGITS[state.target])).toBe(digit);
      expect(state.position - state.target).toBeLessThan(10);
    });
  });

  test("settled +1 increments advance exactly one row each", () => {
    let state = {
      position: initialReelPosition(7),
      target: initialReelPosition(7),
    };
    // 7,8,9 then the 9 -> 0 boundary, then onward
    const digits = [8, 9, 0, 1, 2];
    digits.forEach((digit) => {
      const previousRest = state.target; // where the spring settled
      state = step(state, digit, 1);
      expect(state.target).toBe(state.position - 1);
      const delta = state.target - previousRest;
      // one row down, or the invisible +10 rebase that lands one row down
      expect([-1, 9]).toContain(delta);
      expect(Number(COUNTER_REEL_DIGITS[state.target])).toBe(digit);
    });
  });
});

describe("reelTransform", () => {
  test("offsets whole rows by the row height", () => {
    expect(reelTransform(initialReelPosition(3))).toBe("translateY(-576px)");
    expect(reelTransform(1)).toBe(`translateY(-${COUNTER_REEL_ROW_HEIGHT}px)`);
  });
});

describe("counter mount choreography", () => {
  test("spawn sequences finish inside the counter poll interval", () => {
    const commaTotal =
      COUNTER_COMMA_MOUNT.widthMs +
      COUNTER_COMMA_MOUNT.dropMs +
      COUNTER_COMMA_MOUNT.bounceMs +
      COUNTER_COMMA_MOUNT.settleMs;
    const numberTotal =
      COUNTER_NUMBER_MOUNT.revealMs +
      COUNTER_NUMBER_MOUNT.popMs +
      COUNTER_NUMBER_MOUNT.settleMs;
    expect(commaTotal).toBeLessThan(
      configWith().COUNTER_POLL_INTERVAL as number,
    );
    expect(numberTotal).toBeLessThan(
      configWith().COUNTER_POLL_INTERVAL as number,
    );
  });

  test("comma drop bounces below rest by a small positive offset", () => {
    expect(COUNTER_COMMA_MOUNT.dropFromPx).toBeLessThan(0);
    expect(COUNTER_COMMA_MOUNT.bouncePx).toBeGreaterThan(0);
    expect(COUNTER_COMMA_MOUNT.bouncePx).toBeLessThan(
      -COUNTER_COMMA_MOUNT.dropFromPx,
    );
  });

  test("digit box pop overshoots slightly around unity", () => {
    expect(COUNTER_NUMBER_MOUNT.popScale).toBeGreaterThan(1);
    expect(COUNTER_NUMBER_MOUNT.popScale).toBeLessThan(1.15);
  });
});

describe("isSpawningCounterElement", () => {
  const chars = (value: number) => Array.from(formatCounter(value));

  test("initial render and plain digit changes do not spawn", () => {
    const same = chars(1245132);
    same.forEach((character, index) => {
      expect(isSpawningCounterElement(same, index, character)).toBe(false);
    });
    const before = chars(1245132);
    const after = chars(1245133);
    after.forEach((character, index) => {
      expect(isSpawningCounterElement(before, index, character)).toBe(false);
    });
  });

  test("999 -> 1,000 spawns the comma and the new-length boxes only", () => {
    const before = chars(999);
    const after = chars(1000);
    const spawns = after.map((character, index) =>
      isSpawningCounterElement(before, index, character),
    );
    // 1 , 0 0 0 -> only the comma at index 1 and the boxes at 3 and 4
    expect(spawns).toEqual([false, true, false, true, true]);
  });

  test("999,999 -> 1,000,000 spawns type-switched and new-length slots", () => {
    const before = chars(999999);
    const after = chars(1000000);
    const spawns = after.map((character, index) =>
      isSpawningCounterElement(before, index, character),
    );
    // 1 , 0 0 0 , 0 0 0 -> commas at 1 and 5, digit at 3, new boxes at 7, 8
    expect(spawns).toEqual([
      false,
      true,
      false,
      true,
      false,
      true,
      false,
      true,
      true,
    ]);
  });
});

describe("counter transition timing", () => {
  test("settles inside the counter poll interval", () => {
    // Downward coalescing keeps the reel correct when values overlap;
    // staying inside the poll interval keeps each scroll readable. The mock
    // config mirrors the COUNTER_POLL_INTERVAL default.
    expect(COUNTER_TRANSITION_MS).toBeLessThan(
      configWith().COUNTER_POLL_INTERVAL as number,
    );
  });
});
