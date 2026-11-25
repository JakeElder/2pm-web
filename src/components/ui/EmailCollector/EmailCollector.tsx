"use client";

import { CheckDouble, InfoBox } from "pixelarticons/react";
import type { ReactNode, SubmitEvent, SubmitEventHandler } from "react";
import { useTranslation } from "react-i18next";

import type { FieldProps } from "../../../lib/form-field";
import { CollectorStatus } from "../CollectorStatus";
import { EmailInput } from "../EmailInput";
import { MessageBox } from "../MessageBox";
import { VerificationInput } from "../VerificationInput";
import { VerificationResend } from "../VerificationResend";
import css from "./EmailCollector.module.css";
import {
  canResend,
  type ClientVerificationState,
  type CollectorDisplayState,
  type CollectorState,
  getCollectorDisplayState,
} from "./status";

export type { FieldProps };
export type { ClientVerificationState, CollectorState } from "./status";

export type ServerFormError = { type?: string | number };

export const Root = ({ children }: { children: ReactNode }) => {
  return <div className={css["root"]}>{children}</div>;
};

const noopRequestCode = async () => {};

export const StatusLine = ({
  status,
  showMessage = true,
  showResend = false,
  resendInSeconds,
  resending,
  onRequestCode = noopRequestCode,
}: {
  status: CollectorDisplayState;
  showMessage?: boolean;
  showResend?: boolean;
  resendInSeconds?: number;
  resending?: boolean;
  onRequestCode?: () => Promise<void>;
}) => {
  if (!showMessage && !showResend) {
    return null;
  }

  return (
    <div className={css["status-line"]}>
      {showMessage && (
        <CollectorStatus status={status === "failed" ? "idle" : status} />
      )}
      {showResend && (
        <VerificationResend
          showSeparator={showMessage}
          resendInSeconds={resendInSeconds}
          resending={resending}
          onRequestCode={onRequestCode}
        />
      )}
    </div>
  );
};

export const Body = ({
  state,
  verificationState,
  children,
}: {
  state: CollectorState;
  verificationState: ClientVerificationState;
  children: ReactNode;
}) => {
  return (
    <div
      className={css["body"]}
      data-testid="email-collector"
      data-state={state}
      data-verification-state={verificationState}
    >
      {children}
    </div>
  );
};

const getEmailErrorKey = (invalid?: boolean, serverError?: ServerFormError) => {
  const overloaded = Number(serverError?.type) >= 500;
  return invalid
    ? "email-form.error.invalid-email"
    : serverError?.type === "delivery"
      ? "email-form.error.delivery-failed"
      : overloaded
        ? "email-form.error.server-overloaded"
        : serverError
          ? "email-form.error.send-failed"
          : undefined;
};

const getVerificationErrorKey = (
  invalid?: boolean,
  serverError?: ServerFormError,
) =>
  invalid
    ? "verification-form.error.invalid-code"
    : serverError
      ? "verification-form.error.verification-failed"
      : undefined;

export type EmailFormProps = {
  state: CollectorState;
  field: FieldProps;
  invalid?: boolean;
  serverError?: ServerFormError;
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
  onSubmit,
  onErrorClose,
  disabled = false,
  loading = false,
}: EmailFormProps) => {
  const { t } = useTranslation();
  const errorKey = getEmailErrorKey(invalid, serverError);
  const sending = state === "submitted" || state === "sending";
  const formDisabled =
    disabled || loading || sending || state === "sent" || state === "delivered";

  return (
    <form className={css["email-form"]} noValidate onSubmit={onSubmit}>
      <div className={css["email-row"]}>
        <EmailInput
          field={field}
          errorKey={errorKey}
          disabled={formDisabled}
          loading={loading || sending}
        />
        <button
          className={`${css["button"]} ${css["email-button"]}`}
          type="submit"
          data-testid="email-submit"
          data-loading={loading || sending || undefined}
          disabled={formDisabled}
        >
          {t("email-form.action.submit")}
        </button>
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

export const VerifiedMessage = () => {
  const { t } = useTranslation();
  return (
    <div className={css["verified-message"]}>
      <MessageBox
        testId="verification-verified"
        icon={CheckDouble}
        tone="success"
      >
        {t("email-collector.status.email-address-verified")}
      </MessageBox>
    </div>
  );
};

export type VerificationFormProps = {
  state: ClientVerificationState;
  address: string;
  field: FieldProps;
  invalid?: boolean;
  serverError?: ServerFormError;
  resending?: boolean;
  onSubmit: (event?: SubmitEvent<HTMLFormElement>) => void;
  onErrorClose: () => void;
};

export const VerificationForm = ({
  state,
  address,
  field,
  invalid,
  serverError,
  resending,
  onSubmit,
  onErrorClose,
}: VerificationFormProps) => {
  const { t } = useTranslation();
  const errorKey = getVerificationErrorKey(invalid, serverError);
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
          address={address}
          field={field}
          errorKey={errorKey}
          disabled={disabled}
          masked={state === "valid"}
          onSubmit={onSubmit}
        />
        <button
          className={css["button"]}
          type="submit"
          data-testid="verification-submit"
          data-loading={resending || state === "checking" || undefined}
          disabled={disabled}
        >
          {t("email-form.action.submit")}
        </button>
      </div>
      <MessageBox
        id="verification-error"
        testId="verification-error"
        onClose={onErrorClose}
      >
        {errorKey ? t(errorKey) : undefined}
      </MessageBox>
    </form>
  );
};

export type ContentProps = {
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
  loading?: boolean;
  showMessage?: boolean;
};

export const Content = ({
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
  loading,
  showMessage = true,
}: ContentProps) => {
  const verified = verificationState === "valid";
  const statusInput = {
    loading,
    resending,
    state,
    verificationState,
    resendInSeconds,
  };
  return (
    <>
      <StatusLine
        status={getCollectorDisplayState(statusInput)}
        showMessage={showMessage}
        showResend={canResend(statusInput)}
        resendInSeconds={resendInSeconds}
        resending={resending}
        onRequestCode={onRequestCode}
      />
      <Body state={state} verificationState={verificationState}>
        <EmailForm
          state={state}
          field={emailField}
          invalid={emailInvalid}
          serverError={emailServer}
          onSubmit={onSubmit}
          onErrorClose={onEmailErrorClose}
          disabled={disabled}
          loading={loading}
        />
        {(state === "sent" || state === "delivered") &&
          (verified ? (
            <VerifiedMessage />
          ) : (
            <VerificationForm
              state={verificationState}
              address={address}
              field={codeField}
              invalid={codeInvalid}
              serverError={codeServer}
              resending={resending}
              onSubmit={onVerify}
              onErrorClose={onVerificationErrorClose}
            />
          ))}
      </Body>
    </>
  );
};

const loadingEmailField: FieldProps = {
  name: "email",
  value: "",
  onChange: () => {},
  onBlur: () => {},
  ref: null,
};

const preventSubmit = (event: SubmitEvent<HTMLFormElement>) => {
  event.preventDefault();
};

export const Loading = ({ showMessage = true }: { showMessage?: boolean }) => {
  return (
    <Root>
      <StatusLine status="loading" showMessage={showMessage} />
      <Body state="idle" verificationState="idle">
        <EmailForm
          state="idle"
          field={loadingEmailField}
          onSubmit={preventSubmit}
          onErrorClose={() => {}}
          disabled
          loading
        />
      </Body>
    </Root>
  );
};
