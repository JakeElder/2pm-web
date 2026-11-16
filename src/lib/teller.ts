import { type Static, Type } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";

import { AppError, ErrorCode } from "./errors";
import { Merkle, Proof } from "./merkle";
import { OUTBOUND_REQUEST_TIMEOUT_MS } from "./outbound";
import { RootsCache } from "./roots";
import { Script } from "./script";
import { Sign } from "./sign";

/** teller's /claim response shape (trust boundary: decoded, not trusted). */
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

/** teller client: claim an address, verify it, sign it. */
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

  /**
   * Claims the next address and verifies it against the pinned roots.
   *
   * The roots cache may predate a freshly pushed root, so a failed
   * verification retries once against a fresh fetch.
   *
   * @throws on teller failure, bad response shape, or failed
   *   verification - an unverifiable claim is never returned
   */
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

  /**
   * Claims and clearsigns a verified address.
   *
   * The order - fetch, verify, sign - is the invariant, kept in one
   * place. The script and sig derive from the verified addr, never from
   * teller-served bytes.
   *
   * @param armoredKey - armored ed25519 key used for the clearsign
   * @throws on the same conditions as {@link Teller.claim}, or signing
   */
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
