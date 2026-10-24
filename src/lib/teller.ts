import { Type, type Static } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import { Merkle, Proof } from "./merkle";
import { RootsCache } from "./roots";
import { Script } from "./script";
import { Sign } from "./sign";

const Claim = Type.Object({
  addr: Type.String(),
  proof: Proof,
});
export type Claim = Static<typeof Claim>;

export type ClaimSource = {
  tellerUrl: string;
  rootsUrl: string;
  rootsPat: string;
};

export type SignedClaim = Claim & { script: string; sig: string };

export class Teller {
  private static async fetchClaim(tellerUrl: string): Promise<Claim> {
    const res = await fetch(`${tellerUrl}/claim`);
    if (!res.ok) {
      throw new Error(`teller claim: HTTP ${res.status}`);
    }
    return Value.Decode(Claim, await res.json());
  }

  // Claims the next address from teller and verifies it against the pinned
  // roots. Throws on teller failure, bad shape, or failed verification -
  // an unverifiable claim is never returned.
  static async claim(source: ClaimSource): Promise<Claim> {
    const claim = await Teller.fetchClaim(source.tellerUrl);
    const roots = () => RootsCache.get(source.rootsUrl, source.rootsPat);
    if (Merkle.verify(claim.addr, claim.proof, await roots())) {
      return claim;
    }
    // the roots cache may predate a freshly pushed root - retry once fresh
    RootsCache.clear();
    if (!Merkle.verify(claim.addr, claim.proof, await roots())) {
      throw new Error("claim failed merkle verification");
    }
    return claim;
  }

  // Signs only what merkle verification already vouched for; the order -
  // fetch, verify, sign - is the invariant, kept in one place. The script
  // and sig are derived from the verified addr, never served by teller.
  static async claimSigned(
    source: ClaimSource,
    armoredKey: string,
  ): Promise<SignedClaim> {
    const claim = await Teller.claim(source);
    return {
      ...claim,
      script: Script.fromAddress(claim.addr).toString("hex"),
      sig: await Sign.claim(armoredKey, claim.addr),
    };
  }
}
