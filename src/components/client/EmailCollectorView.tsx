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

import type { EmailState } from "../../lib/db/schema";
import type { Messages } from "../../lib/i18n/messages";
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
  address,
  verified,
  copy,
  onSubmit,
}: {
  state: CollectorState;
  address: string;
  verified: boolean;
  copy: Messages;
  onSubmit: OnEmailSubmit;
}) => {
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
        {copy.submit}
      </button>
      {state !== "idle" && (
        <span className={statusClass} role="status" data-testid="email-status">
          {sending && (
            <MailRight className={css["status-icon"]} aria-hidden="true" />
          )}
          {state === "failed" && (
            <WarningDiamond className={css["status-icon"]} aria-hidden="true" />
          )}
          {emailStatusText(state, verified, copy)}
        </span>
      )}
    </form>
  );
};

const VerificationForm = ({
  state,
  address,
  delivered,
  copy,
  onSubmit,
  onRequestCode,
}: {
  state: ClientVerificationState;
  address: string;
  delivered: boolean;
  copy: Messages;
  onSubmit: OnCodeSubmit;
  onRequestCode: () => Promise<void>;
}) => {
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
          {copy.submit}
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
            {enterOtp ? "enter otp" : state === "valid" ? copy.verified : state}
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
          Request new code
        </button>
      )}
    </form>
  );
};

export type EmailCollectorViewProps = {
  state: CollectorState;
  address: string;
  verificationState: ClientVerificationState;
  copy: Messages;
  onSubmit: OnEmailSubmit;
  onVerify: OnCodeSubmit;
  onRequestCode: () => Promise<void>;
};

export const EmailCollectorView = ({
  state,
  address,
  verificationState,
  copy,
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
        copy={copy}
        onSubmit={onSubmit}
      />
      {(state === "sent" || state === "delivered") && (
        <VerificationForm
          state={verificationState}
          address={address}
          delivered={state === "delivered"}
          copy={copy}
          onSubmit={onVerify}
          onRequestCode={onRequestCode}
        />
      )}
    </div>
  );
};
