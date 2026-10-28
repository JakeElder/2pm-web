import { createHash } from "node:crypto";

import { type Static, Type } from "@sinclair/typebox";

import { Script } from "./script";

const Digest = Type.String({ pattern: "^[0-9a-f]{64}$" });

/** Proof hops for one claim, leaf-to-root (trust boundary: decoded). */
export const Proof = Type.Array(Digest);
export type Proof = Static<typeof Proof>;

/** The pinned root set served by sctk-verify (trust boundary: decoded). */
export const Roots = Type.Array(Digest);
export type Roots = Static<typeof Roots>;

const sha256 = (b: Uint8Array): Buffer =>
  createHash("sha256").update(b).digest();

/** Merkle proof verification compatible with sctk's seal.rs. */
export class Merkle {
  /**
   * Folds a leaf script with its proof hops into a candidate root.
   *
   * Commutative: each parent is sha256 of the lexicographically sorted
   * child pair, hops applied leaf-to-root.
   *
   * @param script - raw scriptPubKey bytes, the leaf preimage
   * @param proof - sibling hashes in leaf-to-root order
   * @returns the candidate root
   *
   * @example
   * ```ts
   * const root = Merkle.fold(scriptBytes, claim.proof);
   * const pinned = roots.includes(root.toString("hex"));
   * ```
   */
  static fold(script: Uint8Array, proof: Proof): Buffer {
    let cur = sha256(script);
    for (const hex of proof) {
      const hop = Buffer.from(hex, "hex");
      const [a, b] = Buffer.compare(cur, hop) <= 0 ? [cur, hop] : [hop, cur];
      cur = sha256(Buffer.concat([a, b]));
    }
    return cur;
  }

  /**
   * Verifies an address against the pinned root set.
   *
   * @param addr - mainnet bech32 address being claimed
   * @param roots - the pinned root set (sctk-verify)
   * @returns true iff the fold lands on a pinned root; false on any
   *   rejection, including malformed addresses
   */
  static verify(addr: string, proof: Proof, roots: Roots): boolean {
    try {
      const root = Merkle.fold(Script.fromAddress(addr), proof).toString("hex");
      return roots.includes(root);
    } catch {
      return false;
    }
  }
}
