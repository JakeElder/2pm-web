import { bech32 } from "@scure/base";
import { describe, expect, test } from "bun:test";

import { Script } from "../src/lib/script";

// Same pool vector as merkle.test.ts: pool idx 6800, partition 5000_10000.
const ADDR = "bc1qyfjuvt82x4c7yhe4vjf7cjgszn8336u7sfswvq9t5dkwhvln4pfqjevphh";
const SCRIPT_HEX =
  "00202265c62cea3571e25f356493ec491014cf18eb9e8260e600aba36cebb3f3a852";

describe("Script.fromAddress", () => {
  test("decodes a mainnet v0 P2WSH address to its scriptPubKey", () => {
    expect(Script.fromAddress(ADDR).toString("hex")).toBe(SCRIPT_HEX);
  });

  test("rejects a non-mainnet hrp", () => {
    const { words } = bech32.decode(ADDR as `${string}1${string}`);
    const tb = bech32.encode("tb", words);
    expect(() => Script.fromAddress(tb)).toThrow("mainnet");
  });

  test("rejects a bad checksum", () => {
    const tampered = ADDR.slice(0, -1) + (ADDR.endsWith("h") ? "q" : "h");
    expect(() => Script.fromAddress(tampered)).toThrow();
  });

  test("rejects a non-32-byte witness program", () => {
    const p2wpkh = bech32.encode("bc", [
      0,
      ...bech32.toWords(new Uint8Array(20)),
    ]);
    expect(() => Script.fromAddress(p2wpkh)).toThrow("P2WSH");
  });
});
