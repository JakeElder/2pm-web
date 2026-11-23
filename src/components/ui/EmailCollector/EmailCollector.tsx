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
import { LoadingMatrix } from "./EmailCollectorLoadingMatrix";
import {
  canResend,
  type ClientVerificationState,
  type CollectorDisplayState,
  type CollectorState,
  getCollectorDisplayState,
  getTransportDisplayState,
  isVerificationDisplayState,
} from "./status";

export type { FieldProps };
export type { ClientVerificationState, CollectorState } from "./status";

export type ServerFormError = { type?: string | number };

export const Root = ({ children }: { children: ReactNode }) => {
  return <div className={css["root"]}>{children}</div>;
};

export const Heading = ({
  loading = false,
  registered = false,
  showMessage = true,
}: {
  loading?: boolean;
  registered?: boolean;
  showMessage?: boolean;
}) => {
  const { t } = useTranslation();
  if (!showMessage) {
    return null;
  }
  if (loading) {
    return (
      <div
        className={css["loading"]}
        role="status"
        aria-label={t("email-collector.status.loading-label")}
        data-testid="email-collector-loading"
      >
        &raquo; {t("email-collector.status.loading")} <LoadingMatrix />
      </div>
    );
  }
  if (registered) {
    return (
      <p
        className={css["description"]}
        data-testid="email-collector-registered"
      >
        &raquo; {t("email-collector.status.registered")}
      </p>
    );
  }
  return (
    <p className={css["description"]}>&raquo; {t("hero.sign-up-updates")}</p>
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
  status: CollectorDisplayState;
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
  status,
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
  const errorKey = getEmailErrorKey(invalid, serverError);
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
        {!verified && <CollectorStatus status={status} />}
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
    <MessageBox
      testId="verification-verified"
      icon={CheckDouble}
      tone="success"
    >
      {t("email-collector.status.email-address-verified")}
    </MessageBox>
  );
};

export type VerificationFormProps = {
  state: ClientVerificationState;
  status: CollectorDisplayState;
  address: string;
  field: FieldProps;
  invalid?: boolean;
  serverError?: ServerFormError;
  resendInSeconds?: number;
  resending?: boolean;
  showResend: boolean;
  onSubmit: (event?: SubmitEvent<HTMLFormElement>) => void;
  onRequestCode: () => Promise<void>;
  onErrorClose: () => void;
};

export const VerificationForm = ({
  state,
  status,
  address,
  field,
  invalid,
  serverError,
  resendInSeconds,
  resending,
  showResend,
  onSubmit,
  onRequestCode,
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
          disabled={disabled}
        >
          {t("email-form.action.submit")}
        </button>
        <CollectorStatus status={status} />
        {showResend && (
          <VerificationResend
            showSeparator={state !== "idle"}
            resendInSeconds={resendInSeconds}
            resending={resending}
            onRequestCode={onRequestCode}
          />
        )}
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
}: ContentProps) => {
  const verified = verificationState === "valid";
  const displayState = getCollectorDisplayState({ state, verificationState });
  const verificationStatus = isVerificationDisplayState(displayState)
    ? displayState
    : "idle";
  return (
    <Body state={state} verificationState={verificationState}>
      <EmailForm
        state={state}
        status={getTransportDisplayState(state)}
        field={emailField}
        invalid={emailInvalid}
        serverError={emailServer}
        verified={verified}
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
            status={verificationStatus}
            address={address}
            field={codeField}
            invalid={codeInvalid}
            serverError={codeServer}
            resendInSeconds={resendInSeconds}
            resending={resending}
            showResend={canResend({
              state,
              verificationState,
              resendInSeconds,
            })}
            onSubmit={onVerify}
            onRequestCode={onRequestCode}
            onErrorClose={onVerificationErrorClose}
          />
        ))}
    </Body>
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
      <Heading loading showMessage={showMessage} />
      <Body state="idle" verificationState="idle">
        <EmailForm
          state="idle"
          status="idle"
          field={loadingEmailField}
          verified={false}
          onSubmit={preventSubmit}
          onErrorClose={() => {}}
          disabled
          loading
        />
      </Body>
    </Root>
  );
};
