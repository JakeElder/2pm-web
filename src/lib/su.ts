import { createHash, timingSafeEqual } from "node:crypto";

// Both sides hashed so the compare is fixed-length; either side absent
// must fail closed, never compare sha256("")==sha256("").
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
