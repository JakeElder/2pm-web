import { describe, expect, test } from "bun:test";
import { bech32 } from "@scure/base";
import { foldProof, scriptFromAddress, verifyClaim } from "../src/lib/claim";

// Vector: pool idx 6800, partition 5000_10000; ROOT is that partition's
// pinned root (sctk-verify). Script and packed proof are the pg row verbatim.
const ADDR = "bc1qyfjuvt82x4c7yhe4vjf7cjgszn8336u7sfswvq9t5dkwhvln4pfqjevphh";
const SCRIPT_HEX =
  "00202265c62cea3571e25f356493ec491014cf18eb9e8260e600aba36cebb3f3a852";
const PACKED_PROOF =
  "b7ba6c040c388665f7ca6124fae288a6b8978ced9318f618aa3467316f8fefd91e" +
  "a09a102c73ddce2a8d64b86c6fb921183946975300ac26dae7f1d94778ad3381c5" +
  "974a301c25558af1b0aeb34fa73bd62127b0582d24e7ed394abf33db0cad8f8a17" +
  "5f49867960ed037cea5fdd7fb5d7413265e6ef1939aa1b0e4bc31dd8dea33dbe7d" +
  "94aaea46db3ea39a335375934ebc68f161d43284ad83b09929394d348d5b97d3e9" +
  "f8f9962a21644aa6e756a0104dd08ad12fb5a7589c3c636c303f470c1e375616ec" +
  "747811bd78ffd2ccaf2d9f0b0c660200bcd44b37185e2826af77a9a801ca5ef3b8" +
  "4bafda545a54f7a76f3b4c49ed6b11028ede8ef51a7629abafe8cf946c2027d413" +
  "032ea327bdcec68af58f20be0e9887b3582b4b50ef3da6ff757bb21b0dfc39eb71" +
  "38841061577875e0032db75a7f8109a1c5c72be89b9b526a65ad2e745c2cf89abc" +
  "64da39dc0707c388314fd3330065e08362fe25161aa1d42dce68e00ded940cbff8" +
  "75cf0b083f13f90f411c0c3fe7b158e450eb6e5ef91d8a008e7d8d31adf339d5b4" +
  "6d0998404051e01ce0c11c5145fa9f3a9c97d61e46861dd218c4686970fa7b1471" +
  "91bc3ae26873ca3e0afe0407aba5838ba08497";
const PROOF = PACKED_PROOF.match(/.{64}/g)!;
const ROOT = "381fcfaa1ffba232a22207a824286dc85fd5052ae8bdf8f4e8ec37e455f70044";

describe("scriptFromAddress", () => {
  test("decodes a mainnet v0 P2WSH address to its scriptPubKey", () => {
    expect(Buffer.from(scriptFromAddress(ADDR)).toString("hex")).toBe(
      SCRIPT_HEX,
    );
  });

  test("rejects a non-mainnet hrp", () => {
    const { words } = bech32.decode(ADDR as `${string}1${string}`);
    const tb = bech32.encode("tb", words);
    expect(() => scriptFromAddress(tb)).toThrow("mainnet");
  });

  test("rejects a bad checksum", () => {
    const tampered = ADDR.slice(0, -1) + (ADDR.endsWith("h") ? "q" : "h");
    expect(() => scriptFromAddress(tampered)).toThrow();
  });

  test("rejects a non-32-byte witness program", () => {
    const p2wpkh = bech32.encode("bc", [
      0,
      ...bech32.toWords(new Uint8Array(20)),
    ]);
    expect(() => scriptFromAddress(p2wpkh)).toThrow("P2WSH");
  });
});

describe("verifyClaim", () => {
  test("folds the real pool vector to the pinned root", () => {
    expect(verifyClaim(ADDR, PROOF, [ROOT])).toBe(true);
  });

  test("rejects when the candidate root is not pinned", () => {
    expect(verifyClaim(ADDR, PROOF, ["00".repeat(32)])).toBe(false);
  });

  test("rejects a truncated proof", () => {
    expect(verifyClaim(ADDR, PROOF.slice(0, -1), [ROOT])).toBe(false);
  });

  test("rejects a tampered proof hop", () => {
    const tampered = [...PROOF];
    tampered[0] = tampered[0]!.replace(
      /^../,
      tampered[0]!.startsWith("00") ? "01" : "00",
    );
    expect(verifyClaim(ADDR, tampered, [ROOT])).toBe(false);
  });

  test("rejects a foreign address carrying the proof", () => {
    const foreign = bech32.encode("bc", [
      0,
      ...bech32.toWords(new Uint8Array(32).fill(1)),
    ]);
    expect(verifyClaim(foreign, PROOF, [ROOT])).toBe(false);
  });
});

describe("foldProof", () => {
  test("leaf is sha256 of the raw script", () => {
    const root = foldProof(Buffer.from(SCRIPT_HEX, "hex"), PROOF);
    expect(root.toString("hex")).toBe(ROOT);
  });
});
