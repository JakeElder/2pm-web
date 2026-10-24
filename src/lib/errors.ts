export const ErrorCode = {
  MAILER_POST_FAILED: "MAILER_POST_FAILED",
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly context: Record<string, unknown> = {},
  ) {
    super(code);
    this.name = "AppError";
  }
}
