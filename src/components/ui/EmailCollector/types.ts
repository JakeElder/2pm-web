import type { ChangeEvent, Ref } from "react";

export type CollectorState =
  "idle" | "submitted" | "sending" | "sent" | "delivered" | "failed";

export type ClientVerificationState =
  "idle" | "checking" | "incorrect" | "locked" | "valid";

export type ServerFormError = { type?: string | number };

export type FieldProps = {
  name: string;
  value: string;
  onChange: (value: string | ChangeEvent<HTMLInputElement>) => void;
  onBlur: () => void;
  ref: Ref<HTMLInputElement>;
};
