export const ErrorCode = {
  MAILER_POST_FAILED: "MAILER_POST_FAILED",
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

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

export const ERRORS = {
  [ErrorCode.MAILER_POST_FAILED]: {
    event: "email.submission.failed",
    status: 502,
    clientMessage: "send failed",
    context: {} as AppErrorContext,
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
