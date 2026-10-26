/** Machine-readable failure codes; the union type for {@link AppError}. */
export const ErrorCode = {
  MAILER_POST_FAILED: "MAILER_POST_FAILED",
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

/** Non-secret operational facts attached to a mailer failure. */
export type AppErrorContext = {
  url: string;
  status?: number;
  cause?: string;
};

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
