"use client";

import { OTPInput, REGEXP_ONLY_DIGITS } from "input-otp";
import type { SubmitEvent } from "react";

import type { FieldProps } from "../../../lib/form-field";
import { verificationMaskCharacter } from "../../../lib/verification-mask";
import css from "./VerificationInput.module.css";

export type VerificationInputProps = {
  address: string;
  field: FieldProps;
  errorKey?: string;
  disabled: boolean;
  masked?: boolean;
  onSubmit: (event?: SubmitEvent<HTMLFormElement>) => void;
};

export const VerificationInput = ({
  address,
  field,
  errorKey,
  disabled,
  masked = false,
  onSubmit,
}: VerificationInputProps) => {
  return (
    <OTPInput
      {...field}
      autoComplete="one-time-code"
      containerClassName={[
        css["otp"],
        errorKey && css["otp-error"],
        disabled && css["otp-disabled"],
      ]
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
              {masked
                ? verificationMaskCharacter(address, index)
                : (slot.char ?? (slot.hasFakeCaret ? "|" : ""))}
            </span>
          ))}
        </>
      )}
    />
  );
};
