import { Type, type Static } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import { scriptFromAddress, Proof, verifyClaim } from "./claim";
import { getRoots, clearRootsCache } from "./roots";
import { signClaim } from "./sign";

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

const fetchClaim = async (tellerUrl: string): Promise<Claim> => {
  const res = await fetch(`${tellerUrl}/claim`);
  if (!res.ok) {
    throw new Error(`teller claim: HTTP ${res.status}`);
  }
  return Value.Decode(Claim, await res.json());
};

export const claimAddress = async (source: ClaimSource): Promise<Claim> => {
  const claim = await fetchClaim(source.tellerUrl);
  const roots = () => getRoots(source.rootsUrl, source.rootsPat);
  if (verifyClaim(claim.addr, claim.proof, await roots())) {
    return claim;
  }
  clearRootsCache();
  if (!verifyClaim(claim.addr, claim.proof, await roots())) {
    throw new Error("claim failed merkle verification");
  }
  return claim;
};

export const claimSignedAddress = async (
  source: ClaimSource,
  armoredKey: string,
): Promise<SignedClaim> => {
  const claim = await claimAddress(source);
  return {
    ...claim,
    script: scriptFromAddress(claim.addr).toString("hex"),
    sig: await signClaim(armoredKey, claim.addr),
  };
};
