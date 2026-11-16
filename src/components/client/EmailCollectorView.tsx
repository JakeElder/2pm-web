"use client";

import { OTPInput, REGEXP_ONLY_DIGITS } from "input-otp";
import {
  CheckDouble,
  Hourglass,
  InfoBox,
  LetterXCircle,
  Lock,
  MailRight,
  Refresh,
} from "pixelarticons/react";
import type { ChangeEvent, Ref, SubmitEvent, SubmitEventHandler } from "react";

import type { EmailState } from "../../lib/db/schema";
import type { Messages } from "../../lib/i18n/messages";
import type { VerificationState } from "../../lib/schemas";
import { verificationMaskCharacter } from "../../lib/verification-mask";
import { ErrorBox } from "../ui/ErrorBox";
import errorBoxCss from "../ui/ErrorBox/ErrorBox.module.css";
import css from "./EmailCollector.module.css";
import { EmailCollectorFrame } from "./EmailCollectorFrame";

export type CollectorState = EmailState | "idle";
export type ClientVerificationState = VerificationState | "checking";

type FieldProps = {
  name: string;
  value: string;
  onChange: (value: string | ChangeEvent<HTMLInputElement>) => void;
  onBlur: () => void;
  ref: Ref<HTMLInputElement>;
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
  loading = false,
}: {
  state: CollectorState;
  field: FieldProps;
  error?: string;
  verified: boolean;
  copy: Messages;
  onSubmit: SubmitEventHandler<HTMLFormElement>;
  onErrorClose: () => void;
  disabled?: boolean;
  loading?: boolean;
}) => {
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
          maxLength={254}
          placeholder={loading ? undefined : "email@address.here"}
          aria-invalid={error ? true : undefined}
          data-loading={loading || undefined}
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
          {loading ? "loading" : copy.submit}
        </button>
        {!verified && state !== "idle" && state !== "failed" && (
          <span
            className={statusClass}
            role="status"
            data-testid="email-status"
          >
            {sending && (
              <MailRight className={css["status-icon"]} aria-hidden="true" />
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
        icon={InfoBox}
      />
    </form>
  );
};

const VerificationForm = ({
  state,
  address,
  field,
  error,
  copy,
  resendInSeconds,
  resending,
  onSubmit,
  onRequestCode,
  onErrorClose,
}: {
  state: ClientVerificationState;
  address: string;
  field: FieldProps;
  error?: string;
  copy: Messages;
  resendInSeconds?: number;
  resending?: boolean;
  onSubmit: (event?: SubmitEvent<HTMLFormElement>) => void;
  onRequestCode: () => Promise<void>;
  onErrorClose: () => void;
}) => {
  const disabled =
    resending ||
    state === "checking" ||
    state === "valid" ||
    state === "locked";
  const showStatus = state !== "idle";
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
            {state === "valid" ? copy.verified : state}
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
  resending?: boolean;
  onSubmit: SubmitEventHandler<HTMLFormElement>;
  onVerify: (event?: SubmitEvent<HTMLFormElement>) => void;
  onRequestCode: () => Promise<void>;
  onEmailErrorClose: () => void;
  onVerificationErrorClose: () => void;
  disabled?: boolean;
  loading?: boolean;
  showMessage?: boolean;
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
  resending,
  onSubmit,
  onVerify,
  onRequestCode,
  onEmailErrorClose,
  onVerificationErrorClose,
  disabled,
  loading,
  showMessage,
}: EmailCollectorViewProps) => {
  return (
    <EmailCollectorFrame
      loading={loading}
      registered={verificationState === "valid"}
      showMessage={showMessage}
    >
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
          loading={loading}
        />
        {(state === "sent" || state === "delivered") &&
          (verificationState === "valid" ? (
            <div
              className={`${errorBoxCss["error-box"]} ${css["verified-box"]}`}
              role="status"
              data-testid="verification-verified"
            >
              <CheckDouble
                className={errorBoxCss["error-icon"]}
                aria-hidden="true"
              />
              <span>email address verified</span>
            </div>
          ) : (
            <VerificationForm
              state={verificationState}
              address={address}
              field={codeField}
              error={verificationError}
              copy={copy}
              resendInSeconds={resendInSeconds}
              resending={resending}
              onSubmit={onVerify}
              onRequestCode={onRequestCode}
              onErrorClose={onVerificationErrorClose}
            />
          ))}
      </div>
    </EmailCollectorFrame>
  );
};
