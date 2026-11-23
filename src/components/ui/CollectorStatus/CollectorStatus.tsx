"use client";

import { Hourglass, LetterXCircle, Lock, MailRight } from "pixelarticons/react";
import { useTranslation } from "react-i18next";

import {
  type CollectorDisplayState,
  isVerificationDisplayState,
} from "../EmailCollector/status";
import css from "./CollectorStatus.module.css";

const statusKeys = {
  sending: "email-form.status.sending",
  sent: "email-form.status.sent",
  delivered: "email-form.status.delivered",
  checking: "verification-form.status.checking",
  incorrect: "verification-form.status.incorrect",
  locked: "verification-form.status.locked",
  verified: "verification-form.status.verified",
} as const;

export type CollectorStatusProps = {
  status: CollectorDisplayState;
};

export const CollectorStatus = ({ status }: CollectorStatusProps) => {
  const { t } = useTranslation();
  if (
    status === "idle" ||
    status === "loading" ||
    status === "resending" ||
    status === "failed"
  ) {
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
        (status === "sending" || status === "checking") && css["pending"],
        (status === "incorrect" || status === "locked") && css["negative"],
        status === "sent" && css["sent"],
        status === "delivered" && css["delivered"],
      ]
        .filter(Boolean)
        .join(" ")}
      role="status"
      data-testid={verification ? "verification-status" : "email-status"}
    >
      {status === "sending" && (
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
