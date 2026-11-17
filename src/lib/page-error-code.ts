import { type ErrorCode, isErrorCode } from "./error-core";

export const pageErrorCodeFromInfo = (info: unknown): ErrorCode | undefined => {
  if (typeof info !== "object" || info === null || !("code" in info)) {
    return undefined;
  }
  return isErrorCode(info.code) ? info.code : undefined;
};
