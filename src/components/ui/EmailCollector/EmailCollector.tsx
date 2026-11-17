"use client";

import type { ReactNode, SubmitEvent, SubmitEventHandler } from "react";
import { useTranslation } from "react-i18next";

import css from "./EmailCollector.module.css";
import { EmailForm } from "./EmailCollectorEmail";
import { LoadingMatrix } from "./EmailCollectorLoadingMatrix";
import {
  VerificationForm,
  VerifiedMessage,
} from "./EmailCollectorVerification";
import type {
  ClientVerificationState,
  CollectorState,
  FieldProps,
  ServerFormError,
} from "./types";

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
  return (
    <Body state={state} verificationState={verificationState}>
      <EmailForm
        state={state}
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
            address={address}
            field={codeField}
            invalid={codeInvalid}
            serverError={codeServer}
            resendInSeconds={resendInSeconds}
            resending={resending}
            onSubmit={onVerify}
            onRequestCode={onRequestCode}
            onErrorClose={onVerificationErrorClose}
          />
        ))}
    </Body>
  );
};
