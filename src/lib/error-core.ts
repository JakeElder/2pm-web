/** Machine-readable failure codes used by {@link AppError}. */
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

/** Non-secret operational facts attached to an AppError. */
export type AppErrorContext = {
  operation?: string;
  url: string;
  status?: number;
  cause?: string;
  compensationCause?: string;
};

type ErrorContextByCode = {
  [ErrorCode.MAILER_POST_FAILED]: AppErrorContext;
  [ErrorCode.CAP_VERIFY_FAILED]: AppErrorContext;
  [ErrorCode.DB_OPERATION_FAILED]: { operation: string; cause?: string };
  [ErrorCode.TELLER_CLAIM_FAILED]: AppErrorContext;
  [ErrorCode.ROOTS_FETCH_FAILED]: AppErrorContext;
  [ErrorCode.CLAIM_VERIFICATION_FAILED]: Partial<AppErrorContext>;
  [ErrorCode.CLAIM_SIGNING_FAILED]: Partial<AppErrorContext>;
  [ErrorCode.SERVER_OVERLOADED]: object;
  [ErrorCode.RATE_LIMITED]: object;
};

/** Operational failure whose message is its greppable code. Context contains
 * non-secret runtime facts only: never tokens or request payloads. */
export class AppError<C extends ErrorCode = ErrorCode> extends Error {
  /** @param context - Non-secret facts included in the failure event. */
  constructor(
    readonly code: C,
    readonly context: ErrorContextByCode[C],
  ) {
    super(code);
    this.name = "AppError";
  }
}
