import { createHash } from "node:crypto";

import { type Static, Type } from "@sinclair/typebox";

import { Script } from "./script";

const Digest = Type.String({ pattern: "^[0-9a-f]{64}$" });
/** Sibling hashes for one claim, ordered leaf-to-root. */
export const Proof = Type.Array(Digest);
export type Proof = Static<typeof Proof>;
/** The pinned root set decoded from sctk-verify. */
export const Roots = Type.Array(Digest);
export type Roots = Static<typeof Roots>;

const sha256 = (b: Uint8Array): Buffer =>
  createHash("sha256").update(b).digest();

/** Verifies Merkle proofs using the same commutative fold as sctk seal.rs. */
export class Merkle {
  /** Folds a leaf script into a candidate root. Each parent hashes the
   * lexicographically sorted child pair, with proof hops applied leaf-to-root. */
  static fold(script: Uint8Array, proof: Proof): Buffer {
    let cur = sha256(script);
    for (const hex of proof) {
      const hop = Buffer.from(hex, "hex");
      const [a, b] = Buffer.compare(cur, hop) <= 0 ? [cur, hop] : [hop, cur];
      cur = sha256(Buffer.concat([a, b]));
    }
    return cur;
  }

  /** Returns true only when the address-derived fold lands on a pinned root;
   * malformed addresses and rejected proofs return false. */
  static verify(addr: string, proof: Proof, roots: Roots): boolean {
    try {
      const root = Merkle.fold(Script.fromAddress(addr), proof).toString("hex");
      return roots.includes(root);
    } catch {
      return false;
    }
  }
}
