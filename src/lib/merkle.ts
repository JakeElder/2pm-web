import { createHash } from "node:crypto";
import { Type, type Static } from "@sinclair/typebox";
import { Script } from "./script";

const Digest = Type.String({ pattern: "^[0-9a-f]{64}$" });
export const Proof = Type.Array(Digest);
export type Proof = Static<typeof Proof>;
export const Roots = Type.Array(Digest);
export type Roots = Static<typeof Roots>;

const sha256 = (b: Uint8Array): Buffer =>
  createHash("sha256").update(b).digest();

export class Merkle {
  // Commutative fold, matching sctk's seal.rs: parent = sha256 of the
  // lexicographically sorted child pair, proof hops leaf-to-root.
  static fold(script: Uint8Array, proof: Proof): Buffer {
    let cur = sha256(script);
    for (const hex of proof) {
      const hop = Buffer.from(hex, "hex");
      const [a, b] = Buffer.compare(cur, hop) <= 0 ? [cur, hop] : [hop, cur];
      cur = sha256(Buffer.concat([a, b]));
    }
    return cur;
  }

  // Returns true iff the address's script folds with the proof to a root
  // in the pinned set. False on any rejection.
  static verify(addr: string, proof: Proof, roots: Roots): boolean {
    try {
      const root = Merkle.fold(Script.fromAddress(addr), proof).toString("hex");
      return roots.includes(root);
    } catch {
      return false;
    }
  }
}
