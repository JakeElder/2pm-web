import { describe, expect, test } from "bun:test";
import { unstable_getErrorInfo } from "waku/minimal/server";

import { ErrorCode } from "../src/lib/errors";
import { createPageError } from "../src/lib/page-error";
import { pageErrorCodeFromInfo } from "../src/lib/page-error-code";

describe("page errors", () => {
  test("preserve their code and HTTP status in Waku error metadata", () => {
    const error = createPageError(ErrorCode.SERVER_OVERLOADED);
    const info = unstable_getErrorInfo(error);

    expect(info?.status).toBe(503);
    expect(pageErrorCodeFromInfo(info)).toBe(ErrorCode.SERVER_OVERLOADED);
  });

  test("preserve rate limiting as a distinct presentation code", () => {
    const error = createPageError(ErrorCode.RATE_LIMITED);
    const info = unstable_getErrorInfo(error);

    expect(info?.status).toBe(429);
    expect(pageErrorCodeFromInfo(info)).toBe(ErrorCode.RATE_LIMITED);
  });

  test("reject missing and unknown codes", () => {
    expect(pageErrorCodeFromInfo(null)).toBeUndefined();
    expect(
      pageErrorCodeFromInfo({ code: "NOT_AN_ERROR_CODE" }),
    ).toBeUndefined();
  });
});
