export type CollectorState =
  "idle" | "submitted" | "sending" | "sent" | "delivered" | "failed";

export type ClientVerificationState =
  "idle" | "checking" | "incorrect" | "locked" | "valid";

export type CollectorDisplayState =
  | "idle"
  | "loading"
  | "sending"
  | "resending"
  | "sent"
  | "delivered"
  | "checking"
  | "incorrect"
  | "locked"
  | "verified"
  | "failed";

export type CollectorStatusInput = {
  loading?: boolean;
  resending?: boolean;
  state: CollectorState;
  verificationState: ClientVerificationState;
  resendInSeconds?: number;
};

export const getCollectorDisplayState = ({
  loading = false,
  resending = false,
  state,
  verificationState,
}: CollectorStatusInput): CollectorDisplayState => {
  if (loading) {
    return "loading";
  }
  if (resending) {
    return "resending";
  }
  switch (verificationState) {
    case "checking":
    case "incorrect":
    case "locked":
      return verificationState;
    case "valid":
      return "verified";
  }
  return getTransportDisplayState(state);
};

export const getTransportDisplayState = (
  state: CollectorState,
): CollectorDisplayState => {
  switch (state) {
    case "submitted":
    case "sending":
      return "sending";
    case "sent":
    case "delivered":
    case "failed":
    case "idle":
      return state;
  }
};

export const isVerificationDisplayState = (
  status: CollectorDisplayState,
): status is "checking" | "incorrect" | "locked" | "verified" =>
  status === "checking" ||
  status === "incorrect" ||
  status === "locked" ||
  status === "verified";

export const canResend = ({
  loading = false,
  state,
  verificationState,
  resendInSeconds,
}: CollectorStatusInput): boolean =>
  !loading &&
  (state === "sent" || state === "delivered") &&
  verificationState !== "checking" &&
  verificationState !== "valid" &&
  (resendInSeconds !== undefined || verificationState === "locked");

export const isResendDisabled = ({
  resending = false,
  resendInSeconds,
}: Pick<CollectorStatusInput, "resending" | "resendInSeconds">): boolean =>
  resending || (resendInSeconds !== undefined && resendInSeconds > 0);
