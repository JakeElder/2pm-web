export const ErrorCode = {
  MAILER_POST_FAILED: "MAILER_POST_FAILED",
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export type AppErrorContext = {
  url: string;
  status?: number;
  cause?: string;
};

export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly context: AppErrorContext,
  ) {
    super(code);
    this.name = "AppError";
  }
}
