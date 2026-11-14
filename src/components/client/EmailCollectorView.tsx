"use client";

import { OTPInput, REGEXP_ONLY_DIGITS } from "input-otp";
import {
  ArrowLeft,
  Check,
  Close,
  Frown,
  Hourglass,
  InfoBox,
  LetterXCircle,
  Lock,
  MailRight,
  Refresh,
} from "pixelarticons/react";
import type { ChangeEvent, Ref, SubmitEvent, SubmitEventHandler } from "react";
import { useTranslation } from "react-i18next";

import type { EmailState } from "../../lib/db/schema";
import type { VerificationState } from "../../lib/schemas";
import { verificationMaskCharacter } from "../../lib/verification-mask";
import css from "./EmailCollector.module.css";

export type CollectorState = EmailState | "idle";
export type ClientVerificationState = VerificationState | "checking";
export type ServerFormError = { type?: string | number };

type FieldProps = {
  name: string;
  value: string;
  onChange: (value: string | ChangeEvent<HTMLInputElement>) => void;
  onBlur: () => void;
  ref: Ref<HTMLInputElement>;
};

const emailStatusKeys = {
  submitted: "email-form.status.submitted",
  sending: "email-form.status.sending",
  sent: "email-form.status.sent",
  delivered: "email-form.status.delivered",
  failed: "email-form.status.failed",
} as const satisfies Record<EmailState, string>;

const verificationStatusKeys = {
  checking: "verification-form.status.checking",
  incorrect: "verification-form.status.incorrect",
  locked: "verification-form.status.locked",
  valid: "verification-form.status.valid",
} as const satisfies Record<Exclude<ClientVerificationState, "idle">, string>;

const ErrorBox = ({
  id,
  errorKey,
  testId,
  onClose,
  icon: Icon = Frown,
}: {
  id: string;
  errorKey?: string;
  testId: string;
  onClose: () => void;
  icon?: typeof Frown;
}) => {
  const { t } = useTranslation();
  if (!errorKey) {
    return null;
  }
  return (
    <div className={css["error-row"]}>
      <div
        className={css["error-box"]}
        id={id}
        role="alert"
        data-testid={testId}
      >
        <Icon className={css["error-icon"]} aria-hidden="true" />
        <span>{t(errorKey)}</span>
      </div>
      <button
        className={css["error-close"]}
        type="button"
        aria-label={t("language-selector.action.close")}
        onClick={onClose}
      >
        <Close className={css["error-close-icon"]} aria-hidden="true" />
      </button>
    </div>
  );
};

const EmailForm = ({
  state,
  field,
  invalid,
  serverError,
  verified,
  onSubmit,
  onErrorClose,
  disabled = false,
}: {
  state: CollectorState;
  field: FieldProps;
  invalid?: boolean;
  serverError?: ServerFormError;
  verified: boolean;
  onSubmit: SubmitEventHandler<HTMLFormElement>;
  onErrorClose: () => void;
  disabled?: boolean;
}) => {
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
  const statusClass = [
    css["status"],
    (verified || state === "sent" || state === "delivered") && css["success"],
    sending && css["pending"],
    state === "sent" && css["sent"],
    state === "delivered" && css["delivered"],
    verified && css["verified"],
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <form className={css["email-form"]} noValidate onSubmit={onSubmit}>
      <div className={css["email-row"]}>
        <input
          {...field}
          className={css["input"]}
          type="email"
          autoComplete="email"
          placeholder={t("email-form.placeholder")}
          aria-invalid={errorKey ? true : undefined}
          aria-describedby={errorKey ? "email-error" : undefined}
          data-testid="email-address"
          disabled={formDisabled}
        />
        <button
          className={css["button"]}
          type="submit"
          data-testid="email-submit"
          disabled={formDisabled}
        >
          {t("email-form.action.submit")}
        </button>
        {state !== "idle" && state !== "failed" && (
          <span
            className={statusClass}
            role="status"
            data-testid="email-status"
          >
            {sending && (
              <MailRight className={css["status-icon"]} aria-hidden="true" />
            )}
            {verified
              ? t("verification-form.status.verified")
              : t(
                  sending
                    ? emailStatusKeys.sending
                    : emailStatusKeys[state],
                )}
          </span>
        )}
      </div>
      <ErrorBox
        id="email-error"
        errorKey={errorKey}
        testId="email-error"
        onClose={onErrorClose}
        icon={InfoBox}
      />
    </form>
  );
};

const VerificationForm = ({
  state,
  address,
  field,
  invalid,
  serverError,
  delivered,
  resendInSeconds,
  resending,
  onSubmit,
  onRequestCode,
  onErrorClose,
}: {
  state: ClientVerificationState;
  address: string;
  field: FieldProps;
  invalid?: boolean;
  serverError?: ServerFormError;
  delivered: boolean;
  resendInSeconds?: number;
  resending?: boolean;
  onSubmit: (event?: SubmitEvent<HTMLFormElement>) => void;
  onRequestCode: () => Promise<void>;
  onErrorClose: () => void;
}) => {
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
  const enterOtp = delivered && state === "idle";
  const showStatus = state !== "idle" || enterOtp;
  const showResend =
    state !== "checking" &&
    state !== "valid" &&
    (resendInSeconds !== undefined || state === "locked");

  return (
    <form
      className={css["verification-form"]}
      data-disabled={disabled || undefined}
      noValidate
      onSubmit={onSubmit}
    >
      <div className={css["verification-row"]}>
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
        <button
          className={css["button"]}
          type="submit"
          data-testid="verification-submit"
          disabled={disabled}
        >
          {t("email-form.action.submit")}
        </button>
        {showStatus && (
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
            {enterOtp && (
              <ArrowLeft className={css["status-icon"]} aria-hidden="true" />
            )}
            {state === "checking" && (
              <Hourglass className={css["status-icon"]} aria-hidden="true" />
            )}
            {state === "incorrect" && (
              <LetterXCircle
                className={css["status-icon"]}
                aria-hidden="true"
              />
            )}
            {state === "locked" && (
              <Lock className={css["status-icon"]} aria-hidden="true" />
            )}
            {enterOtp
              ? t("verification-form.prompt.enter-otp")
              : state === "valid"
                ? t("verification-form.status.verified")
                : t(verificationStatusKeys[state])}
          </span>
        )}
        {showStatus && showResend && (
          <span className={css["resend-separator"]} aria-hidden="true">
            |
          </span>
        )}
        {showResend && (
          <button
            className={css["resend-button"]}
            type="button"
            data-testid="verification-new-code"
            disabled={
              resending ||
              (resendInSeconds !== undefined && resendInSeconds > 0)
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
        )}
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

export type EmailCollectorViewProps = {
  state: CollectorState;
  address: string;
  emailField: FieldProps;
  codeField: FieldProps;
  emailInvalid?: boolean;
  emailServer?: ServerFormError;
  codeInvalid?: boolean;
  codeServer?: ServerFormError;
  verificationState: ClientVerificationState;
  resendInSeconds?: number;
  resending?: boolean;
  onSubmit: SubmitEventHandler<HTMLFormElement>;
  onVerify: (event?: SubmitEvent<HTMLFormElement>) => void;
  onRequestCode: () => Promise<void>;
  onEmailErrorClose: () => void;
  onVerificationErrorClose: () => void;
  disabled?: boolean;
};

export const EmailCollectorView = ({
  state,
  address,
  emailField,
  codeField,
  emailInvalid,
  emailServer,
  codeInvalid,
  codeServer,
  verificationState,
  resendInSeconds,
  resending,
  onSubmit,
  onVerify,
  onRequestCode,
  onEmailErrorClose,
  onVerificationErrorClose,
  disabled,
}: EmailCollectorViewProps) => {
  const { t } = useTranslation();
  const verified = verificationState === "valid";
  return (
    <div
      className={css["root"]}
      data-testid="email-collector"
      data-state={state}
      data-verification-state={verificationState}
    >
      <EmailForm
        state={state}
        field={emailField}
        invalid={emailInvalid}
        serverError={emailServer}
        verified={verificationState === "valid"}
        onSubmit={onSubmit}
        onErrorClose={onEmailErrorClose}
        disabled={disabled}
      />
      {(state === "sent" || state === "delivered") &&
        (verified ? (
          <div
            className={`${css["error-box"]} ${css["verified-box"]}`}
            role="status"
            data-testid="verification-verified"
          >
            <Check className={css["error-icon"]} aria-hidden="true" />
            <span>{t("email-collector.status.email-address-verified")}</span>
          </div>
        ) : (
          <VerificationForm
            state={verificationState}
            address={address}
            field={codeField}
            invalid={codeInvalid}
            serverError={codeServer}
            delivered={state === "delivered"}
            resendInSeconds={resendInSeconds}
            resending={resending}
            onSubmit={onVerify}
            onRequestCode={onRequestCode}
            onErrorClose={onVerificationErrorClose}
          />
        ))}
    </div>
  );
};
