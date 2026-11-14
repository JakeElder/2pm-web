import { type ErrorCode, isErrorCode } from "./errors";

export const pageErrorCodeFromInfo = (info: unknown): ErrorCode | undefined => {
  if (typeof info !== "object" || info === null || !("code" in info)) {
    return undefined;
  }
  return isErrorCode(info.code) ? info.code : undefined;
};
