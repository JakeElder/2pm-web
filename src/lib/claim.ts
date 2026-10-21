import { createHash } from "node:crypto";
import { bech32 } from "@scure/base";
import { Type, type Static } from "@sinclair/typebox";

const Digest = Type.String({ pattern: "^[0-9a-f]{64}$" });
export const Proof = Type.Array(Digest);
export type Proof = Static<typeof Proof>;
export const Roots = Type.Array(Digest);
export type Roots = Static<typeof Roots>;

const sha256 = (b: Uint8Array): Buffer =>
  createHash("sha256").update(b).digest();

// The decode is the trust anchor: the script is derived from the address
// being paid, never from server-supplied bytes. Mainnet v0 P2WSH only.
export const scriptFromAddress = (addr: string): Buffer => {
  const { prefix, words } = bech32.decode(addr as `${string}1${string}`);
  if (prefix !== "bc") {
    throw new Error("address is not mainnet");
  }
  const [version, ...programWords] = words;
  if (version !== 0) {
    throw new Error("address is not witness v0");
  }
  const program = bech32.fromWords(programWords);
  if (program.length !== 32) {
    throw new Error("address is not P2WSH");
  }
  return Buffer.concat([Buffer.from([0x00, 0x20]), Buffer.from(program)]);
};

// Commutative fold, matching sctk's seal.rs: parent = sha256 of the
// lexicographically sorted child pair, proof hops leaf-to-root.
export const foldProof = (script: Uint8Array, proof: Proof): Buffer => {
  let cur = sha256(script);
  for (const hex of proof) {
    const hop = Buffer.from(hex, "hex");
    const [a, b] = Buffer.compare(cur, hop) <= 0 ? [cur, hop] : [hop, cur];
    cur = sha256(Buffer.concat([a, b]));
  }
  return cur;
};

// Returns true iff the address's script folds with the proof to a root
// in the pinned set. False on any rejection.
export const verifyClaim = (
  addr: string,
  proof: Proof,
  roots: Roots,
): boolean => {
  try {
    const root = foldProof(scriptFromAddress(addr), proof).toString("hex");
    return roots.includes(root);
  } catch {
    return false;
  }
};
