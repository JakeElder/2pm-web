import { AppError, type AppErrorContext, ErrorCode } from "./error-core";
import { t } from "./i18n/t";

export { AppError, ErrorCode, isErrorCode } from "./error-core";
export type { AppErrorContext } from "./error-core";

/** Translates a pg failure without carrying SQL or parameter values forward. */
export const databaseError = (operation: string, err: unknown): AppError =>
  new AppError(ErrorCode.DB_OPERATION_FAILED, {
    operation,
    cause: err instanceof Error ? err.name : String(err),
  });

type ClaimErrorContext = Partial<AppErrorContext>;

type ErrorDefinition = {
  event: string;
  status: number;
  clientMessage: () => string;
  context: object;
};

/** Known operational failures and their boundary contract: registered event,
 * client-safe response, status, and exact non-secret context. */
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
