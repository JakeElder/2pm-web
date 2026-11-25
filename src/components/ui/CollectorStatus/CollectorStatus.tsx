"use client";

import {
  Hourglass,
  LetterXCircle,
  Lock,
  Mail,
  MailRight,
} from "pixelarticons/react";
import { useTranslation } from "react-i18next";

import { LoadingMatrix } from "../EmailCollector/EmailCollectorLoadingMatrix";
import {
  type CollectorDisplayState,
  isVerificationDisplayState,
} from "../EmailCollector/status";
import css from "./CollectorStatus.module.css";

const statusKeys = {
  idle: "hero.sign-up-updates",
  loading: "email-collector.status.loading",
  sending: "email-form.status.sending",
  resending: "email-form.status.resending",
  sent: "email-form.status.sent",
  delivered: "email-form.status.delivered",
  checking: "verification-form.status.checking",
  incorrect: "verification-form.status.incorrect",
  locked: "verification-form.status.locked",
  verified: "email-collector.status.registered",
} as const;

export type CollectorStatusProps = {
  status: CollectorDisplayState;
};

export const CollectorStatus = ({ status }: CollectorStatusProps) => {
  const { t } = useTranslation();
  if (status === "failed") {
    return null;
  }

  const verification = isVerificationDisplayState(status);
  return (
    <span
      className={[
        css["status"],
        (status === "sent" ||
          status === "delivered" ||
          status === "verified") &&
          css["success"],
        (status === "sending" ||
          status === "resending" ||
          status === "checking") &&
          css["pending"],
        (status === "incorrect" || status === "locked") && css["negative"],
        status === "sent" && css["sent"],
        status === "delivered" && css["delivered"],
      ]
        .filter(Boolean)
        .join(" ")}
      role="status"
      aria-label={
        status === "loading"
          ? t("email-collector.status.loading-label")
          : undefined
      }
      data-testid={
        status === "loading"
          ? "email-collector-loading"
          : status === "verified"
            ? "email-collector-registered"
            : status === "idle"
              ? undefined
              : verification
                ? "verification-status"
                : "email-status"
      }
    >
      {status === "idle" && (
        <Mail className={css["status-icon"]} aria-hidden="true" />
      )}
      {status === "loading" && <LoadingMatrix />}
      {(status === "sending" || status === "resending") && (
        <MailRight className={css["status-icon"]} aria-hidden="true" />
      )}
      {status === "checking" && (
        <Hourglass className={css["status-icon"]} aria-hidden="true" />
      )}
      {status === "incorrect" && (
        <LetterXCircle className={css["status-icon"]} aria-hidden="true" />
      )}
      {status === "locked" && (
        <Lock className={css["status-icon"]} aria-hidden="true" />
      )}
      {t(statusKeys[status])}
    </span>
  );
};
