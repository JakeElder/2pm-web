"use client";

import { InfoBox, MailRight } from "pixelarticons/react";
import type { SubmitEventHandler } from "react";
import { useTranslation } from "react-i18next";

import { MessageBox } from "../MessageBox";
import css from "./EmailCollector.module.css";
import type { CollectorState, FieldProps, ServerFormError } from "./types";

const emailStatusKeys = {
  submitted: "email-form.status.submitted",
  sending: "email-form.status.sending",
  sent: "email-form.status.sent",
  delivered: "email-form.status.delivered",
  failed: "email-form.status.failed",
} as const satisfies Record<Exclude<CollectorState, "idle">, string>;

export const EmailInput = ({
  field,
  errorKey,
  disabled,
  loading = false,
}: {
  field: FieldProps;
  errorKey?: string;
  disabled: boolean;
  loading?: boolean;
}) => {
  const { t } = useTranslation();
  return (
    <input
      {...field}
      className={css["input"]}
      type="email"
      autoComplete="email"
      maxLength={254}
      placeholder={loading ? undefined : t("email-form.placeholder")}
      aria-invalid={errorKey ? true : undefined}
      data-loading={loading || undefined}
      aria-describedby={errorKey ? "email-error" : undefined}
      data-testid="email-address"
      disabled={disabled}
    />
  );
};

export const EmailStatus = ({ state }: { state: CollectorState }) => {
  const { t } = useTranslation();
  if (state === "idle" || state === "failed") {
    return null;
  }

  const sending = state === "submitted" || state === "sending";
  const statusClass = [
    css["status"],
    (state === "sent" || state === "delivered") && css["success"],
    sending && css["pending"],
    state === "sent" && css["sent"],
    state === "delivered" && css["delivered"],
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <span className={statusClass} role="status" data-testid="email-status">
      {sending && (
        <MailRight className={css["status-icon"]} aria-hidden="true" />
      )}
      {t(sending ? emailStatusKeys.sending : emailStatusKeys[state])}
    </span>
  );
};

export type EmailFormProps = {
  state: CollectorState;
  field: FieldProps;
  invalid?: boolean;
  serverError?: ServerFormError;
  verified: boolean;
  onSubmit: SubmitEventHandler<HTMLFormElement>;
  onErrorClose: () => void;
  disabled?: boolean;
  loading?: boolean;
};

export const EmailForm = ({
  state,
  field,
  invalid,
  serverError,
  verified,
  onSubmit,
  onErrorClose,
  disabled = false,
  loading = false,
}: EmailFormProps) => {
  const { t } = useTranslation();
  const overloaded = Number(serverError?.type) >= 500;
  const errorKey = invalid
    ? "email-form.error.invalid-email"
    : serverError?.type === "delivery"
      ? "email-form.error.delivery-failed"
      : overloaded
        ? "email-form.error.server-overloaded"
        : serverError
          ? "email-form.error.send-failed"
          : undefined;
  const sending = state === "submitted" || state === "sending";
  const formDisabled =
    disabled || sending || state === "sent" || state === "delivered";

  return (
    <form className={css["email-form"]} noValidate onSubmit={onSubmit}>
      <div className={css["email-row"]}>
        <EmailInput
          field={field}
          errorKey={errorKey}
          disabled={formDisabled}
          loading={loading}
        />
        <button
          className={css["button"]}
          type="submit"
          data-testid="email-submit"
          disabled={formDisabled}
        >
          {loading
            ? t("email-collector.status.loading")
            : t("email-form.action.submit")}
        </button>
        {!verified && <EmailStatus state={state} />}
      </div>
      <MessageBox
        id="email-error"
        testId="email-error"
        onClose={onErrorClose}
        icon={InfoBox}
      >
        {errorKey ? t(errorKey) : undefined}
      </MessageBox>
    </form>
  );
};
