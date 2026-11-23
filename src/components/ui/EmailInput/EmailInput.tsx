"use client";

import { useTranslation } from "react-i18next";

import type { FieldProps } from "../../../lib/form-field";
import css from "./EmailInput.module.css";

export type EmailInputProps = {
  field: FieldProps;
  errorKey?: string;
  disabled: boolean;
  loading?: boolean;
};

export const EmailInput = ({
  field,
  errorKey,
  disabled,
  loading = false,
}: EmailInputProps) => {
  const { t } = useTranslation();
  return (
    <input
      {...field}
      className={css["input"]}
      type="email"
      autoComplete="email"
      maxLength={254}
      placeholder={loading ? undefined : t("email-form.placeholder")}
      aria-invalid={errorKey ? true : undefined}
      data-loading={loading || undefined}
      aria-describedby={errorKey ? "email-error" : undefined}
      data-testid="email-address"
      disabled={disabled}
    />
  );
};
