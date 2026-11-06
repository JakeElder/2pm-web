import { describe, expect, test } from "bun:test";

import { hexToHsl, hslToHex } from "../src/components/ui/DesignLanguage/color";

describe("design language color conversion", () => {
  test("converts HSL channels to hex", () => {
    expect(hslToHex({ h: 0, s: 100, l: 50 })).toBe("#ff0000");
    expect(hslToHex({ h: 120, s: 100, l: 25 })).toBe("#008000");
    expect(hslToHex({ h: 180, s: 50, l: 50 })).toBe("#40bfbf");
    expect(hslToHex({ h: 240, s: 100, l: 50 })).toBe("#0000ff");
    expect(hslToHex({ h: 0, s: 0, l: 100 })).toBe("#ffffff");
    expect(hslToHex({ h: 360, s: 100, l: 50 })).toBe("#ff0000");
  });

  test("derives HSL channels from theme hex values", () => {
    expect(hexToHsl("#ff0000")).toEqual({ h: 0, s: 100, l: 50 });
    expect(hexToHsl("#e06c75")).toEqual({ h: 355, s: 65, l: 65 });
    expect(hexToHsl("#abc")).toEqual({ h: 210, s: 25, l: 73 });
    expect(hexToHsl(" #000000 ")).toEqual({ h: 0, s: 0, l: 0 });
  });

  test("rejects unsupported values", () => {
    expect(hexToHsl("red")).toBeNull();
    expect(hexToHsl("#12345")).toBeNull();
    expect(hexToHsl("rgb(0, 0, 0)")).toBeNull();
  });
});
