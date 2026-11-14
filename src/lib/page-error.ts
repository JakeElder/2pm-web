import { unstable_createCustomError } from "waku/minimal/server";

import { type ErrorCode, ERRORS } from "./errors";

export const createPageError = (code: ErrorCode): Error => {
  const info = { code, status: ERRORS[code].status };
  return unstable_createCustomError(code, info);
};
