import type {
  ClientVerificationState,
  CollectorState,
} from "./ui/EmailCollector";

export type EmailCollectorInitialState = {
  state: CollectorState;
  address: string;
  verificationState: ClientVerificationState;
  resendInSeconds: number;
};

export const idleEmailCollectorState: EmailCollectorInitialState = {
  state: "idle",
  address: "",
  verificationState: "idle",
  resendInSeconds: 0,
};
