"use client";

import { typeboxResolver } from "@hookform/resolvers/typebox";
import { OTPInput, REGEXP_ONLY_DIGITS } from "input-otp";
import {
  ArrowLeft,
  Hourglass,
  LetterXCircle,
  Lock,
  MailRight,
  WarningDiamond,
} from "pixelarticons/react";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";

import type { EmailState } from "../../lib/db/schema";
import {
  CreateEmail,
  type VerificationState,
  VerifyEmail,
} from "../../lib/schemas";
import { verificationMaskCharacter } from "../../lib/verification-mask";
import css from "./EmailCollector.module.css";

export type EmailFormValues = { email: string };
export type CodeFormValues = { code: string };
export type CollectorState = EmailState | "idle";
export type ClientVerificationState = VerificationState | "checking";
type OnEmailSubmit = (values: EmailFormValues) => Promise<void>;
type OnCodeSubmit = (values: CodeFormValues) => Promise<void>;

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

const EmailForm = ({
  state,
  address,
  verified,
  onSubmit,
}: {
  state: CollectorState;
  address: string;
  verified: boolean;
  onSubmit: OnEmailSubmit;
}) => {
  const { t } = useTranslation();
  const { register, handleSubmit, reset } = useForm<EmailFormValues>({
    defaultValues: { email: address },
    resolver: typeboxResolver(CreateEmail),
  });

  useEffect(() => {
    if (address) {
      reset({ email: address });
    }
  }, [address, reset]);
  const sending = state === "submitted" || state === "sending";
  const disabled = sending || state === "sent" || state === "delivered";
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
    <form className={css["email-form"]} onSubmit={handleSubmit(onSubmit)}>
      <input
        {...register("email")}
        className={css["input"]}
        data-testid="email-address"
        defaultValue={address}
        disabled={disabled}
      />
      <button
        className={css["button"]}
        type="submit"
        data-testid="email-submit"
        disabled={disabled}
      >
        {t("email-form.action.submit")}
      </button>
      {state !== "idle" && (
        <span className={statusClass} role="status" data-testid="email-status">
          {sending && (
            <MailRight className={css["status-icon"]} aria-hidden="true" />
          )}
          {state === "failed" && (
            <WarningDiamond className={css["status-icon"]} aria-hidden="true" />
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
    </form>
  );
};

const VerificationForm = ({
  state,
  address,
  delivered,
  onSubmit,
  onRequestCode,
}: {
  state: ClientVerificationState;
  address: string;
  delivered: boolean;
  onSubmit: OnCodeSubmit;
  onRequestCode: () => Promise<void>;
}) => {
  const { t } = useTranslation();
  const { control, handleSubmit } = useForm<CodeFormValues>({
    defaultValues: { code: "" },
    resolver: typeboxResolver(VerifyEmail),
  });
  const disabled =
    state === "checking" || state === "valid" || state === "locked";
  const enterOtp = delivered && state === "idle";

  return (
    <form
      className={css["verification-form"]}
      data-disabled={disabled || undefined}
      onSubmit={handleSubmit(onSubmit)}
    >
      <div className={css["verification-row"]}>
        <Controller
          control={control}
          name="code"
          render={({ field }) => (
            <OTPInput
              {...field}
              autoComplete="one-time-code"
              containerClassName={css["otp"]}
              data-testid="verification-code"
              disabled={disabled}
              inputMode="numeric"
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
        {(state !== "idle" || enterOtp) && (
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
      </div>
      {state === "locked" && (
        <button
          className={css["button"]}
          type="button"
          data-testid="verification-new-code"
          onClick={() => void onRequestCode()}
        >
          {t("verification-form.action.request-new-code")}
        </button>
      )}
    </form>
  );
};

export type EmailCollectorViewProps = {
  state: CollectorState;
  address: string;
  verificationState: ClientVerificationState;
  onSubmit: OnEmailSubmit;
  onVerify: OnCodeSubmit;
  onRequestCode: () => Promise<void>;
};

export const EmailCollectorView = ({
  state,
  address,
  verificationState,
  onSubmit,
  onVerify,
  onRequestCode,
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
        address={address}
        verified={verificationState === "valid"}
        onSubmit={onSubmit}
      />
      {(state === "sent" || state === "delivered") && (
        <VerificationForm
          state={verificationState}
          address={address}
          delivered={state === "delivered"}
          onSubmit={onVerify}
          onRequestCode={onRequestCode}
        />
      )}
    </div>
  );
};
