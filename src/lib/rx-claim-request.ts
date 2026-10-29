import { Value } from "@sinclair/typebox/value";

import type { AbuseProtectionOperation } from "./events";
import { withServerBoundary } from "./failure";
import { t } from "./i18n/t";
import { Logger } from "./log";
import { RxClaimRequest } from "./schemas";
import type { Claim, ClaimSource } from "./teller";

export type RxClaimRequestDependencies = {
  source: ClaimSource;
  verifyCap: (
    token: unknown,
    operation: AbuseProtectionOperation,
  ) => Promise<boolean>;
  protect: (req: Request) => Promise<Response | null>;
  claim: (source: ClaimSource) => Promise<Claim>;
};

export const handleRxClaimRequest = async (
  req: Request,
  deps: RxClaimRequestDependencies,
) =>
  withServerBoundary("POST /api/rx-claims", req, async () => {
    const body: unknown = await req.json().catch(() => null);
    if (!Value.Check(RxClaimRequest, body)) {
      return new Response(t("rx-claim.error.bad-request"), { status: 400 });
    }
    if (!(await deps.verifyCap(body.capToken, "api.rx-claims"))) {
      Logger.event("rx.claim.rejected", { reason: "cap_invalid" });
      return new Response(t("failure.response.cap-verification-failed"), {
        status: 400,
      });
    }
    const protectedResponse = await deps.protect(req);
    if (protectedResponse) {
      return protectedResponse;
    }
    const claim = await deps.claim(deps.source);
    Logger.event("rx.claim.issued", { proofDigests: claim.proof.length });
    return Response.json(claim);
  });
