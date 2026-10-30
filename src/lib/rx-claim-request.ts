import { Value } from "@sinclair/typebox/value";

import type { CapOperation } from "./events";
import { withFailureBoundary, withServerBoundary } from "./failure";
import { t } from "./i18n/t";
import { Logger } from "./log";
import { withOperationSpan } from "./otel";
import { RxClaimRequest } from "./schemas";
import type { Claim, ClaimSource } from "./teller";

export type RxClaimRequestDependencies = {
  source: ClaimSource;
  checkCap: (
    token: unknown,
    operation: CapOperation,
  ) => Promise<Response | null>;
  protect: (req: Request) => Promise<Response | null>;
  claim: (source: ClaimSource) => Promise<Claim>;
};

export const handleRxClaimRequest = async (
  req: Request,
  deps: RxClaimRequestDependencies,
) =>
  withServerBoundary("POST /api/rx-claims", req, async () =>
    withFailureBoundary("api.rx-claims", async () => {
      const body: unknown = await req.json().catch(() => null);
      if (!Value.Check(RxClaimRequest, body)) {
        return new Response(t("rx-claim.error.bad-request"), { status: 400 });
      }
      const capResponse = await deps.checkCap(body.capToken, "api.rx-claims");
      if (capResponse) {
        return capResponse;
      }
      const protectedResponse = await deps.protect(req);
      if (protectedResponse) {
        return protectedResponse;
      }
      const claim = await withOperationSpan("rx.claim.issue", () =>
        deps.claim(deps.source),
      );
      Logger.event("rx.claim.issued", { proofDigests: claim.proof.length });
      return Response.json(claim);
    }),
  );
