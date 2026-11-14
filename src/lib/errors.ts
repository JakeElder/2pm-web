import { t } from "./i18n/t";

export const ErrorCode = {
  MAILER_POST_FAILED: "MAILER_POST_FAILED",
  CAP_VERIFY_FAILED: "CAP_VERIFY_FAILED",
  DB_OPERATION_FAILED: "DB_OPERATION_FAILED",
  TELLER_CLAIM_FAILED: "TELLER_CLAIM_FAILED",
  ROOTS_FETCH_FAILED: "ROOTS_FETCH_FAILED",
  CLAIM_VERIFICATION_FAILED: "CLAIM_VERIFICATION_FAILED",
  CLAIM_SIGNING_FAILED: "CLAIM_SIGNING_FAILED",
  SERVER_OVERLOADED: "SERVER_OVERLOADED",
  RATE_LIMITED: "RATE_LIMITED",
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export const isErrorCode = (value: unknown): value is ErrorCode =>
  typeof value === "string" &&
  Object.values(ErrorCode).includes(value as ErrorCode);

export const databaseError = (operation: string, err: unknown): AppError =>
  new AppError(ErrorCode.DB_OPERATION_FAILED, {
    operation,
    cause: err instanceof Error ? err.name : String(err),
  });

export type AppErrorContext = {
  operation?: string;
  url: string;
  status?: number;
  cause?: string;
  compensationCause?: string;
};

type ClaimErrorContext = Partial<AppErrorContext>;

type ErrorDefinition = {
  event: string;
  status: number;
  clientMessage: () => string;
  context: object;
};

export const ERRORS = {
  [ErrorCode.MAILER_POST_FAILED]: {
    event: "email.submission.failed",
    status: 502,
    clientMessage: () => "send failed",
    context: {} as AppErrorContext,
  },
  [ErrorCode.CAP_VERIFY_FAILED]: {
    event: "abuse.protection.failed",
    status: 502,
    clientMessage: () => t("failure.response.verification-failed"),
    context: {} as AppErrorContext,
  },
  [ErrorCode.DB_OPERATION_FAILED]: {
    event: "server.request.failed",
    status: 500,
    clientMessage: () => t("failure.response.internal-error"),
    context: {} as { operation: string; cause?: string },
  },
  [ErrorCode.TELLER_CLAIM_FAILED]: {
    event: "rx.claim.failed",
    status: 502,
    clientMessage: () => t("home.error.claim-failed"),
    context: {} as AppErrorContext,
  },
  [ErrorCode.ROOTS_FETCH_FAILED]: {
    event: "rx.claim.failed",
    status: 502,
    clientMessage: () => t("home.error.claim-failed"),
    context: {} as AppErrorContext,
  },
  [ErrorCode.CLAIM_VERIFICATION_FAILED]: {
    event: "rx.claim.failed",
    status: 502,
    clientMessage: () => t("home.error.claim-failed"),
    context: {} as ClaimErrorContext,
  },
  [ErrorCode.CLAIM_SIGNING_FAILED]: {
    event: "rx.claim.failed",
    status: 500,
    clientMessage: () => t("home.error.claim-failed"),
    context: {} as ClaimErrorContext,
  },
  [ErrorCode.SERVER_OVERLOADED]: {
    event: "server.request.failed",
    status: 503,
    clientMessage: () => "server overloaded",
    context: {},
  },
  [ErrorCode.RATE_LIMITED]: {
    event: "server.request.failed",
    status: 429,
    clientMessage: () => "rate limited",
    context: {},
  },
} as const satisfies Record<ErrorCode, ErrorDefinition>;

export class AppError<C extends ErrorCode = ErrorCode> extends Error {
  constructor(
    readonly code: C,
    readonly context: (typeof ERRORS)[C]["context"],
  ) {
    super(code);
    this.name = "AppError";
  }
}
