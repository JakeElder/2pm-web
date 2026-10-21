import { createHash, timingSafeEqual } from "node:crypto";

export const isSu = (
  configuredToken: string,
  presentedHeader: string | null,
): boolean => {
  if (!configuredToken || !presentedHeader) {
    return false;
  }
  const expected = createHash("sha256").update(configuredToken).digest();
  const provided = createHash("sha256").update(presentedHeader).digest();
  return timingSafeEqual(provided, expected);
};

export type SuVariables = { su: boolean };
