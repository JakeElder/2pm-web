import { Type, type Static } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import { Proof, verifyClaim } from "./claim";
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

export type SignedClaim = Claim & { sig: string };

const fetchClaim = async (tellerUrl: string): Promise<Claim> => {
  const res = await fetch(`${tellerUrl}/claim`);
  if (!res.ok) {
    throw new Error(`teller claim: HTTP ${res.status}`);
  }
  return Value.Decode(Claim, await res.json());
};

// Claims the next address from teller and verifies it against the pinned
// roots. Throws on teller failure, bad shape, or failed verification -
// an unverifiable claim is never returned.
export const claimAddress = async (source: ClaimSource): Promise<Claim> => {
  const claim = await fetchClaim(source.tellerUrl);
  const roots = () => getRoots(source.rootsUrl, source.rootsPat);
  if (verifyClaim(claim.addr, claim.proof, await roots())) {
    return claim;
  }
  // the roots cache may predate a freshly pushed root - retry once fresh
  clearRootsCache();
  if (!verifyClaim(claim.addr, claim.proof, await roots())) {
    throw new Error("claim failed merkle verification");
  }
  return claim;
};

// Signs only what merkle verification already vouched for; the order -
// fetch, verify, sign - is the invariant, kept in one place.
export const claimSignedAddress = async (
  source: ClaimSource,
  armoredKey: string,
): Promise<SignedClaim> => {
  const claim = await claimAddress(source);
  return { ...claim, sig: await signClaim(armoredKey, claim.addr) };
};
