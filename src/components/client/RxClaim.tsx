"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { GetInvolved } from "../ui/GetInvolved";
import { BtcQr } from "./BtcQr";
import { consumeCapToken, primeCap } from "./cap";
import { RxClaimView } from "./RxClaimView";

const claimAddress = (claim: unknown) => {
  if (!claim || typeof claim !== "object" || !("addr" in claim)) {
    return undefined;
  }
  return typeof claim.addr === "string" ? claim.addr : undefined;
};

export const RxClaim = ({ capApiEndpoint }: { capApiEndpoint?: string }) => {
  const [claim, setClaim] = useState<unknown>();
  const [showQr, setShowQr] = useState(false);
  const [showClaim, setShowClaim] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const btcAddress = claimAddress(claim);
  const { t } = useTranslation();

  useEffect(() => {
    primeCap(capApiEndpoint);
  }, [capApiEndpoint]);

  const requestClaim = async () => {
    if (requesting) {
      return;
    }
    setRequesting(true);
    try {
      const capToken = await consumeCapToken(capApiEndpoint);
      const res = await fetch("/api/rx-claims", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(capToken ? { capToken } : {}),
      });
      setClaim(res.ok ? await res.json() : { error: await res.text() });
    } catch {
      setClaim({ error: t("home.error.claim-failed") });
    } finally {
      setRequesting(false);
    }
  };

  return (
    <>
      <GetInvolved.Donate
        btcAddress={btcAddress}
        requesting={requesting}
        showQr={showQr}
        showClaim={showClaim}
        onRequest={() => void requestClaim()}
        onToggleQr={() => {
          setShowQr((visible) => !visible);
          setShowClaim(false);
        }}
        onToggleClaim={() => {
          setShowClaim((visible) => !visible);
          setShowQr(false);
        }}
      />
      {showQr && btcAddress && <BtcQr address={btcAddress} />}
      {showClaim && <RxClaimView claim={claim} />}
    </>
  );
};
