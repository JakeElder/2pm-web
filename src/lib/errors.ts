/** Machine-readable failure codes; the union type for {@link AppError}. */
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

/** Translate a pg failure without carrying SQL or parameter values forward. */
export const databaseError = (operation: string, err: unknown): AppError =>
  new AppError(ErrorCode.DB_OPERATION_FAILED, {
    operation,
    cause: err instanceof Error ? err.name : String(err),
  });

/** Non-secret operational facts attached to a mailer failure. */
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
  clientMessage: string;
  context: object;
};

/**
 * Known operational failures and their complete boundary contract: the
 * registered event, client-safe response, and exact non-secret context.
 */
export const ERRORS = {
  [ErrorCode.MAILER_POST_FAILED]: {
    event: "email.submission.failed",
    status: 502,
    clientMessage: "send failed",
    context: {} as AppErrorContext,
  },
  [ErrorCode.CAP_VERIFY_FAILED]: {
    event: "abuse.protection.failed",
    status: 502,
    clientMessage: "verification failed",
    context: {} as AppErrorContext,
  },
  [ErrorCode.DB_OPERATION_FAILED]: {
    event: "server.request.failed",
    status: 500,
    clientMessage: "internal error",
    context: {} as { operation: string; cause?: string },
  },
  [ErrorCode.TELLER_CLAIM_FAILED]: {
    event: "rx.claim.failed",
    status: 502,
    clientMessage: "claim failed",
    context: {} as AppErrorContext,
  },
  [ErrorCode.ROOTS_FETCH_FAILED]: {
    event: "rx.claim.failed",
    status: 502,
    clientMessage: "claim failed",
    context: {} as AppErrorContext,
  },
  [ErrorCode.CLAIM_VERIFICATION_FAILED]: {
    event: "rx.claim.failed",
    status: 502,
    clientMessage: "claim failed",
    context: {} as ClaimErrorContext,
  },
  [ErrorCode.CLAIM_SIGNING_FAILED]: {
    event: "rx.claim.failed",
    status: 500,
    clientMessage: "claim failed",
    context: {} as ClaimErrorContext,
  },
  [ErrorCode.SERVER_OVERLOADED]: {
    event: "server.request.failed",
    status: 503,
    clientMessage: "server overloaded",
    context: {},
  },
  [ErrorCode.RATE_LIMITED]: {
    event: "server.request.failed",
    status: 429,
    clientMessage: "rate limited",
    context: {},
  },
} as const satisfies Record<ErrorCode, ErrorDefinition>;

/**
 * Operational failure carrying a code for log filtering.
 *
 * message is the code itself - one greppable string, details live in
 * context. context holds non-secret runtime facts only (urls, statuses,
 * causes): never tokens, never payloads.
 */
export class AppError<C extends ErrorCode = ErrorCode> extends Error {
  /**
   * @param context - facts for the log line; spread by the route catch
   */
  constructor(
    readonly code: C,
    readonly context: (typeof ERRORS)[C]["context"],
  ) {
    super(code);
    this.name = "AppError";
  }
}
