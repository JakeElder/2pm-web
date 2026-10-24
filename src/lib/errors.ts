/** Machine-readable failure codes; the union type for {@link AppError}. */
export const ErrorCode = {
  MAILER_POST_FAILED: "MAILER_POST_FAILED",
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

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
    readonly context: Record<string, unknown> = {},
  ) {
    super(code);
    this.name = "AppError";
  }
}
