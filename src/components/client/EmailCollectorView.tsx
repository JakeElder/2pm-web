"use client";

import { OTPInput, REGEXP_ONLY_DIGITS } from "input-otp";
import {
  ArrowLeft,
  Frown,
  Hourglass,
  LetterXCircle,
  Lock,
  MailRight,
  Refresh,
  WarningDiamond,
} from "pixelarticons/react";
import type { ChangeEvent, FormEvent, FormEventHandler, Ref } from "react";

import type { EmailState } from "../../lib/db/schema";
import type { Messages } from "../../lib/i18n/messages";
import type { VerificationState } from "../../lib/schemas";
import { verificationMaskCharacter } from "../../lib/verification-mask";
import css from "./EmailCollector.module.css";

export type CollectorState = EmailState | "idle";
export type ClientVerificationState = VerificationState | "checking";

type FieldProps = {
  name: string;
  value: string;
  onChange: (value: string | ChangeEvent<HTMLInputElement>) => void;
  onBlur: () => void;
  ref: Ref<HTMLInputElement>;
};

const ErrorBox = ({
  id,
  message,
  testId,
  onClose,
  icon: Icon = WarningDiamond,
}: {
  id: string;
  message?: string;
  testId: string;
  onClose: () => void;
  icon?: typeof WarningDiamond;
}) => {
  if (!message) {
    return null;
  }
  return (
    <div className={css["error-box"]} id={id} role="alert" data-testid={testId}>
      <Icon className={css["error-icon"]} aria-hidden="true" />
      <span>{message}</span>
      <button className={css["error-close"]} type="button" onClick={onClose}>
        close
      </button>
    </div>
  );
};

const emailStatusText = (
  state: CollectorState,
  verified: boolean,
  copy: Messages,
): string => {
  if (verified) {
    return copy.verified;
  }
  switch (state) {
    case "submitted":
    case "sending":
      return "sending";
    case "sent":
      return copy.sent;
    case "delivered":
      return copy.delivered;
    default:
      return state;
  }
};

const EmailForm = ({
  state,
  field,
  error,
  verified,
  copy,
  onSubmit,
  onErrorClose,
  disabled = false,
}: {
  state: CollectorState;
  field: FieldProps;
  error?: string;
  verified: boolean;
  copy: Messages;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onErrorClose: () => void;
  disabled?: boolean;
}) => {
  const sending = state === "submitted" || state === "sending";
  const formDisabled =
    disabled || sending || state === "sent" || state === "delivered";
  const statusClass = [
    css["status"],
    (verified || state === "sent" || state === "delivered") && css["success"],
    state === "failed" && css["negative"],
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
          placeholder="email@address.here"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "email-error" : undefined}
          data-testid="email-address"
          disabled={formDisabled}
        />
        <button
          className={css["button"]}
          type="submit"
          data-testid="email-submit"
          disabled={formDisabled}
        >
          {copy.submit}
        </button>
        {state !== "idle" && (
          <span
            className={statusClass}
            role="status"
            data-testid="email-status"
          >
            {sending && (
              <MailRight className={css["status-icon"]} aria-hidden="true" />
            )}
            {state === "failed" && (
              <WarningDiamond
                className={css["status-icon"]}
                aria-hidden="true"
              />
            )}
            {emailStatusText(state, verified, copy)}
          </span>
        )}
      </div>
      <ErrorBox
        id="email-error"
        message={error}
        testId="email-error"
        onClose={onErrorClose}
        icon={error === copy.serverOverloaded ? Frown : WarningDiamond}
      />
    </form>
  );
};

const VerificationForm = ({
  state,
  address,
  field,
  error,
  delivered,
  copy,
  resendInSeconds,
  onSubmit,
  onRequestCode,
  onErrorClose,
}: {
  state: ClientVerificationState;
  address: string;
  field: FieldProps;
  error?: string;
  delivered: boolean;
  copy: Messages;
  resendInSeconds?: number;
  onSubmit: (event?: FormEvent<HTMLFormElement>) => void;
  onRequestCode: () => Promise<void>;
  onErrorClose: () => void;
}) => {
  const disabled =
    state === "checking" || state === "valid" || state === "locked";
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
          containerClassName={[css["otp"], error && css["otp-error"]]
            .filter(Boolean)
            .join(" ")}
          data-testid="verification-code"
          disabled={disabled}
          inputMode="numeric"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "verification-error" : undefined}
          maxLength={6}
          pattern={REGEXP_ONLY_DIGITS}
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
          {copy.submit}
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
            {enterOtp ? "enter otp" : state === "valid" ? copy.verified : state}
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
            disabled={resendInSeconds !== undefined && resendInSeconds > 0}
            onClick={() => void onRequestCode()}
          >
            <Refresh className={css["status-icon"]} aria-hidden="true" />
            request another otp
            {resendInSeconds ? ` in ${resendInSeconds}s` : ""}
          </button>
        )}
      </div>
      <ErrorBox
        id="verification-error"
        message={error}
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
  emailError?: string;
  verificationError?: string;
  verificationState: ClientVerificationState;
  copy: Messages;
  resendInSeconds?: number;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onVerify: (event?: FormEvent<HTMLFormElement>) => void;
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
  emailError,
  verificationError,
  verificationState,
  copy,
  resendInSeconds,
  onSubmit,
  onVerify,
  onRequestCode,
  onEmailErrorClose,
  onVerificationErrorClose,
  disabled,
}: EmailCollectorViewProps) => {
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
        error={emailError}
        verified={verificationState === "valid"}
        copy={copy}
        onSubmit={onSubmit}
        onErrorClose={onEmailErrorClose}
        disabled={disabled}
      />
      {(state === "sent" || state === "delivered") && (
        <VerificationForm
          state={verificationState}
          address={address}
          field={codeField}
          error={verificationError}
          delivered={state === "delivered"}
          copy={copy}
          resendInSeconds={resendInSeconds}
          onSubmit={onVerify}
          onRequestCode={onRequestCode}
          onErrorClose={onVerificationErrorClose}
        />
      )}
    </div>
  );
};
