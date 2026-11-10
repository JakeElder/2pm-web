"use client";

import copyTextToClipboard from "copy-text-to-clipboard";
import { Blocks, CheckDouble, Copy, Money } from "pixelarticons/react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import css from "./GetInvolved.module.css";
import * as GetInvolved from "./GetInvolvedSection";

const BTC_ADDRESS =
  "bc1qg59auj5wp08k9wtxax92w2rxwykeh4z8glxeqw4w5z3dzz47pyrqysreg3";

export const Donate = ({
  btcAddress,
  showClaim,
  onToggleClaim,
}: {
  btcAddress?: string;
  showClaim: boolean;
  onToggleClaim: () => void;
}) => {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const copyTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  useEffect(() => () => clearTimeout(copyTimeout.current), []);

  const copyBtcAddress = () => {
    if (!btcAddress) {
      return;
    }
    const didCopy = copyTextToClipboard(btcAddress);
    setCopied(didCopy);
    if (didCopy) {
      clearTimeout(copyTimeout.current);
      copyTimeout.current = setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <GetInvolved.Section
      className={showClaim ? css["claim-expanded"] : undefined}
    >
      <GetInvolved.Header>
        <GetInvolved.Heading>
          {t("get-involved.donate.title")}
        </GetInvolved.Heading>
        <GetInvolved.Icon icon={Money} />
      </GetInvolved.Header>
      <GetInvolved.Body>
        <span className={css["btc-group"]}>
          <code className={[css["chip"], css["btc-address"]].join(" ")}>
            {btcAddress || BTC_ADDRESS.replace(/./g, "\u00a0")}
          </code>
          <span className={css["btc-actions"]}>
            <button
              className={css["btc-action"]}
              type="button"
              disabled={!btcAddress}
              aria-live="polite"
              onClick={() => void copyBtcAddress()}
            >
              {copied ? (
                <CheckDouble aria-hidden="true" />
              ) : (
                <Copy aria-hidden="true" />
              )}
              {copied
                ? t("get-involved.donate.status.copied")
                : t("get-involved.donate.action.copy")}
            </button>
            <GetInvolved.Separator />
            <button
              className={[css["btc-action"], showClaim && css["active"]]
                .filter(Boolean)
                .join(" ")}
              type="button"
              disabled={!btcAddress}
              aria-expanded={showClaim}
              aria-controls="rx-claim"
              onClick={onToggleClaim}
            >
              <Blocks aria-hidden="true" />{" "}
              {t("get-involved.donate.action.verify")}
            </button>
          </span>
        </span>
      </GetInvolved.Body>
    </GetInvolved.Section>
  );
};
