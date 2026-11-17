import { type Static, Type } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";

import { AppError, ErrorCode } from "./errors";
import { Merkle, Proof } from "./merkle";
import { OUTBOUND_REQUEST_TIMEOUT_MS } from "./outbound";
import { RootsCache } from "./roots";
import { Script } from "./script";
import { Sign } from "./sign";

/** Teller's decoded claim response; decoding does not make its claim trustworthy. */
const Claim = Type.Object({
  addr: Type.String(),
  proof: Proof,
});
export type Claim = Static<typeof Claim>;

/** Endpoints and credentials needed to claim and verify an address. */
export type ClaimSource = {
  tellerUrl: string;
  rootsUrl: string;
  rootsPat: string;
};

export type SignedClaim = Claim & { script: string; sig: string };

/** Claims an address, verifies its proof, and signs only the verified address. */
export class Teller {
  private static async fetchClaim(tellerUrl: string): Promise<Claim> {
    const url = `${tellerUrl}/claim`;
    try {
      const res = await fetch(url, {
        method: "POST",
        signal: AbortSignal.timeout(OUTBOUND_REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) {
        throw new AppError(ErrorCode.TELLER_CLAIM_FAILED, {
          url,
          status: res.status,
        });
      }
      return Value.Decode(Claim, await res.json());
    } catch (err) {
      if (err instanceof AppError) {
        throw err;
      }
      throw new AppError(ErrorCode.TELLER_CLAIM_FAILED, {
        url,
        cause: String(err),
      });
    }
  }

  /** Claims and verifies the next address. A failed verification retries once
   * with fresh roots because the cache may predate a newly pushed root.
   * @throws If fetching, decoding, or verification fails. */
  static async claim(source: ClaimSource): Promise<Claim> {
    const claim = await Teller.fetchClaim(source.tellerUrl);
    const roots = () => RootsCache.get(source.rootsUrl, source.rootsPat);
    if (Merkle.verify(claim.addr, claim.proof, await roots())) {
      return claim;
    }
    RootsCache.clear();
    if (!Merkle.verify(claim.addr, claim.proof, await roots())) {
      throw new AppError(ErrorCode.CLAIM_VERIFICATION_FAILED, {
        cause: "claim failed merkle verification",
      });
    }
    return claim;
  }

  /** Claims and clearsigns a verified address. Fetch, verify, then sign is the
   * invariant; script and signature both derive from the verified address. */
  static async claimSigned(
    source: ClaimSource,
    armoredKey: string,
  ): Promise<SignedClaim> {
    const claim = await Teller.claim(source);
    try {
      return {
        script: Script.fromAddress(claim.addr).toString("hex"),
        proof: claim.proof,
        addr: claim.addr,
        sig: await Sign.claim(armoredKey, claim.addr),
      };
    } catch (err) {
      throw new AppError(ErrorCode.CLAIM_SIGNING_FAILED, {
        cause: String(err),
      });
    }
  }
}
