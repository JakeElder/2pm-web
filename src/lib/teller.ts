import { Type, type Static } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import { config } from "./config";
import { Proof, verifyClaim } from "./claim";
import { getRoots, clearRootsCache } from "./roots";

const Claim = Type.Object({
  addr: Type.String(),
  proof: Proof,
});
export type Claim = Static<typeof Claim>;

const fetchClaim = async (): Promise<Claim> => {
  const res = await fetch(`${config.TELLER_URL}/claim`);
  if (!res.ok) {
    throw new Error(`teller claim: HTTP ${res.status}`);
  }
  return Value.Decode(Claim, await res.json());
};

export const claimAddress = async (): Promise<Claim> => {
  const claim = await fetchClaim();
  if (verifyClaim(claim.addr, claim.proof, await getRoots())) {
    return claim;
  }
  clearRootsCache();
  if (!verifyClaim(claim.addr, claim.proof, await getRoots())) {
    throw new Error("claim failed merkle verification");
  }
  return claim;
};
