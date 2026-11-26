"use client";

import copyTextToClipboard from "copy-text-to-clipboard";
import { Blocks, CheckDouble, Copy, ExternalLink } from "pixelarticons/react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import css from "./RxClaim.module.css";

const CLAIM_SKELETON = `{
  "script": null,
  "proof": null,
  "addr": null,
  "sig": null
}`;

const formatClaim = (claim: unknown) =>
  JSON.stringify(claim, null, 2)?.replace(
    /("proof": )\[\n([\s\S]*?)\n\s*\]/,
    (_match, prefix: string, proofs: string) =>
      `${prefix}[${proofs
        .split("\n")
        .map((line) => line.trim())
        .join(" ")}]`,
  );

export const RxClaimView = ({ claim }: { claim?: unknown }) => {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const copyTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const text =
    claim === undefined ? CLAIM_SKELETON : (formatClaim(claim) ?? "");

  useEffect(() => () => clearTimeout(copyTimeout.current), []);

  const copyClaim = () => {
    if (claim === undefined) {
      return;
    }
    const didCopy = copyTextToClipboard(text);
    setCopied(didCopy);
    if (didCopy) {
      clearTimeout(copyTimeout.current);
      copyTimeout.current = setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className={css["claim-wrapper"]}>
      <div className={css["claim-separator"]} />
      <p className={css["claim-description"]}>
        <span className={css["claim-description-line"]}>
          <span>{t("rx-claim.description")}</span>
        </span>
      </p>
      <pre
        className={css["claim"]}
        id="rx-claim"
        aria-busy={claim === undefined}
        aria-hidden={claim === undefined || undefined}
        data-testid="rx-claim"
      >
        {text}
      </pre>
      <div className={css["claim-actions"]}>
        <button
          className={css["claim-action"]}
          type="button"
          disabled={claim === undefined}
          aria-live="polite"
          onClick={() => void copyClaim()}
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
        <span className={css["claim-action-separator"]}> | </span>
        {claim === undefined ? (
          <button className={css["claim-action"]} type="button" disabled>
            <ExternalLink aria-hidden="true" />{" "}
            {t("rx-claim.action.merkle-roots-pgp")}
          </button>
        ) : (
          <a
            className={css["claim-action"]}
            href="https://github.com/JakeElder/2pm-rx-verify/blob/main/verify.md"
            target="_blank"
            rel="noreferrer"
          >
            <ExternalLink aria-hidden="true" />{" "}
            {t("rx-claim.action.merkle-roots-pgp")}
          </a>
        )}
      </div>
    </div>
  );
};
