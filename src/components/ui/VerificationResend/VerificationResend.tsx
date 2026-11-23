"use client";

import { Refresh } from "pixelarticons/react";
import { useTranslation } from "react-i18next";

import { isResendDisabled } from "../EmailCollector/status";
import css from "./VerificationResend.module.css";

export type VerificationResendProps = {
  showSeparator?: boolean;
  resendInSeconds?: number;
  resending?: boolean;
  onRequestCode: () => Promise<void>;
};

export const VerificationResend = ({
  showSeparator = false,
  resendInSeconds,
  resending,
  onRequestCode,
}: VerificationResendProps) => {
  const { t } = useTranslation();
  return (
    <>
      {showSeparator && (
        <span className={css["resend-separator"]} aria-hidden="true">
          |
        </span>
      )}
      <button
        className={css["resend-button"]}
        type="button"
        data-testid="verification-new-code"
        disabled={isResendDisabled({ resending, resendInSeconds })}
        onClick={() => void onRequestCode()}
      >
        <Refresh className={css["status-icon"]} aria-hidden="true" />
        {t("verification-form.action.request-another-otp")}
        {resendInSeconds
          ? ` ${t("verification-form.action.request-another-otp-in", {
              seconds: resendInSeconds,
            })}`
          : ""}
      </button>
    </>
  );
};
