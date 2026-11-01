"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { GetInvolved } from "../ui/GetInvolved";
import { solveCap } from "./cap";
import { RxClaimView } from "./RxClaimView";

const claimAddress = (claim: unknown) => {
  if (!claim || typeof claim !== "object" || !("addr" in claim)) {
    return undefined;
  }
  return typeof claim.addr === "string" ? claim.addr : undefined;
};

export const RxClaim = ({ capApiEndpoint }: { capApiEndpoint?: string }) => {
  const [claim, setClaim] = useState<unknown>();
  const [showClaim, setShowClaim] = useState(false);
  const requested = useRef(false);
  const { t } = useTranslation();

  useEffect(() => {
    if (requested.current) {
      return;
    }
    requested.current = true;
    void (async () => {
      try {
        const capToken = await solveCap(capApiEndpoint);
        const res = await fetch("/api/rx-claims", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(capToken ? { capToken } : {}),
        });
        setClaim(res.ok ? await res.json() : { error: await res.text() });
      } catch {
        setClaim({ error: t("home.error.claim-failed") });
      }
    })();
  }, [capApiEndpoint]);

  return (
    <>
      <GetInvolved.Donate
        btcAddress={claimAddress(claim)}
        showClaim={showClaim}
        onToggleClaim={() => setShowClaim((visible) => !visible)}
      />
      {showClaim && <RxClaimView claim={claim} />}
    </>
  );
};
