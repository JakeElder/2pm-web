import { describe, expect, test } from "bun:test";

import { verificationMaskCharacter } from "../src/lib/verification-mask";

const maskFor = (address: string) =>
  Array.from({ length: 6 }, (_, index) =>
    verificationMaskCharacter(address, index),
  ).join("");

describe("verificationMaskCharacter", () => {
  test("produces a stable six-character mask", () => {
    const first = maskFor("name@example.com");

    expect(maskFor("name@example.com")).toBe(first);
    expect(first).toMatch(/^[#$%!@]{6}$/);
  });

  test("normalizes the email address", () => {
    expect(maskFor(" Name@Example.com ")).toBe(maskFor("name@example.com"));
  });
});
