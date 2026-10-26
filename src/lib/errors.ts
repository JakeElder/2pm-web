/** Machine-readable failure codes; the union type for {@link AppError}. */
export const ErrorCode = {
  MAILER_POST_FAILED: "MAILER_POST_FAILED",
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

/** Non-secret operational facts attached to an {@link AppError}. */
export type AppErrorContext = {
  url: string;
  status?: number;
  cause?: string;
};

/**
 * Operational failure carrying a code for log filtering.
 *
 * message is the code itself - one greppable string, details live in
 * context. context holds non-secret runtime facts only (urls, statuses,
 * causes): never tokens, never payloads.
 */
export class AppError extends Error {
  /**
   * @param context - facts for the log line; spread by the route catch
   */
  constructor(
    readonly code: ErrorCode,
    readonly context: AppErrorContext,
  ) {
    super(code);
    this.name = "AppError";
  }
}
