"use client";

import { OTPInput, REGEXP_ONLY_DIGITS } from "input-otp";
import {
  CheckDouble,
  Hourglass,
  LetterXCircle,
  Lock,
  Refresh,
} from "pixelarticons/react";
import type { SubmitEvent } from "react";
import { useTranslation } from "react-i18next";

import { verificationMaskCharacter } from "../../../lib/verification-mask";
import { ErrorBox } from "../ErrorBox";
import errorBoxCss from "../ErrorBox/ErrorBox.module.css";
import css from "./EmailCollector.module.css";
import type {
  ClientVerificationState,
  FieldProps,
  ServerFormError,
} from "./types";

const verificationStatusKeys = {
  checking: "verification-form.status.checking",
  incorrect: "verification-form.status.incorrect",
  locked: "verification-form.status.locked",
  valid: "verification-form.status.valid",
} as const satisfies Record<Exclude<ClientVerificationState, "idle">, string>;

export const VerificationInput = ({
  state,
  address,
  field,
  errorKey,
  disabled,
  onSubmit,
}: {
  state: ClientVerificationState;
  address: string;
  field: FieldProps;
  errorKey?: string;
  disabled: boolean;
  onSubmit: (event?: SubmitEvent<HTMLFormElement>) => void;
}) => {
  return (
    <OTPInput
      {...field}
      autoComplete="one-time-code"
      containerClassName={[css["otp"], errorKey && css["otp-error"]]
        .filter(Boolean)
        .join(" ")}
      data-testid="verification-code"
      disabled={disabled}
      inputMode="numeric"
      aria-invalid={errorKey ? true : undefined}
      aria-describedby={errorKey ? "verification-error" : undefined}
      maxLength={6}
      pattern={REGEXP_ONLY_DIGITS}
      onPaste={(event) => {
        const code = event.clipboardData.getData("text").trim();
        if (!/^\d{6}$/.test(code)) {
          return;
        }
        field.onChange(code);
        onSubmit();
      }}
      render={({ slots }) => (
        <>
          {slots.map((slot, index) => (
            <span
              className={css["slot"]}
              data-active={slot.isActive || undefined}
              key={index}
            >
              {state === "valid"
                ? verificationMaskCharacter(address, index)
                : (slot.char ?? (slot.hasFakeCaret ? "|" : ""))}
            </span>
          ))}
        </>
      )}
    />
  );
};

export const VerificationStatus = ({
  state,
}: {
  state: ClientVerificationState;
}) => {
  const { t } = useTranslation();
  if (state === "idle") {
    return null;
  }

  return (
    <span
      className={[
        css["status"],
        state === "valid" && css["success"],
        state === "checking" && css["pending"],
        (state === "incorrect" || state === "locked") && css["negative"],
      ]
        .filter(Boolean)
        .join(" ")}
      role="status"
      data-testid="verification-status"
    >
      {state === "checking" && (
        <Hourglass className={css["status-icon"]} aria-hidden="true" />
      )}
      {state === "incorrect" && (
        <LetterXCircle className={css["status-icon"]} aria-hidden="true" />
      )}
      {state === "locked" && (
        <Lock className={css["status-icon"]} aria-hidden="true" />
      )}
      {state === "valid"
        ? t("verification-form.status.verified")
        : t(verificationStatusKeys[state])}
    </span>
  );
};

export const VerificationResend = ({
  state,
  resendInSeconds,
  resending,
  onRequestCode,
}: {
  state: ClientVerificationState;
  resendInSeconds?: number;
  resending?: boolean;
  onRequestCode: () => Promise<void>;
}) => {
  const { t } = useTranslation();
  const showStatus = state !== "idle";
  const showResend =
    state !== "checking" &&
    state !== "valid" &&
    (resendInSeconds !== undefined || state === "locked");

  if (!showResend) {
    return null;
  }

  return (
    <>
      {showStatus && (
        <span className={css["resend-separator"]} aria-hidden="true">
          |
        </span>
      )}
      <button
        className={css["resend-button"]}
        type="button"
        data-testid="verification-new-code"
        disabled={
          resending || (resendInSeconds !== undefined && resendInSeconds > 0)
        }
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

export const VerifiedMessage = () => {
  const { t } = useTranslation();
  return (
    <div
      className={`${errorBoxCss["error-box"]} ${css["verified-box"]}`}
      role="status"
      data-testid="verification-verified"
    >
      <CheckDouble className={errorBoxCss["error-icon"]} aria-hidden="true" />
      <span>{t("email-collector.status.email-address-verified")}</span>
    </div>
  );
};

export type VerificationFormProps = {
  state: ClientVerificationState;
  address: string;
  field: FieldProps;
  invalid?: boolean;
  serverError?: ServerFormError;
  resendInSeconds?: number;
  resending?: boolean;
  onSubmit: (event?: SubmitEvent<HTMLFormElement>) => void;
  onRequestCode: () => Promise<void>;
  onErrorClose: () => void;
};

export const VerificationForm = ({
  state,
  address,
  field,
  invalid,
  serverError,
  resendInSeconds,
  resending,
  onSubmit,
  onRequestCode,
  onErrorClose,
}: VerificationFormProps) => {
  const { t } = useTranslation();
  const errorKey = invalid
    ? "verification-form.error.invalid-code"
    : serverError
      ? "verification-form.error.verification-failed"
      : undefined;
  const disabled =
    resending ||
    state === "checking" ||
    state === "valid" ||
    state === "locked";

  return (
    <form
      className={css["verification-form"]}
      data-disabled={disabled || undefined}
      noValidate
      onSubmit={onSubmit}
    >
      <div className={css["verification-row"]}>
        <VerificationInput
          state={state}
          address={address}
          field={field}
          errorKey={errorKey}
          disabled={disabled}
          onSubmit={onSubmit}
        />
        <button
          className={css["button"]}
          type="submit"
          data-testid="verification-submit"
          disabled={disabled}
        >
          {t("email-form.action.submit")}
        </button>
        <VerificationStatus state={state} />
        <VerificationResend
          state={state}
          resendInSeconds={resendInSeconds}
          resending={resending}
          onRequestCode={onRequestCode}
        />
      </div>
      <ErrorBox
        id="verification-error"
        errorKey={errorKey}
        testId="verification-error"
        onClose={onErrorClose}
      />
    </form>
  );
};
