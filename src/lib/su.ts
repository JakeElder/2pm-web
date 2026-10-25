import { createHash, timingSafeEqual } from "node:crypto";

// Both sides hashed so the compare is fixed-length; either side absent
// must fail closed, never compare sha256("")==sha256("").
export const tokenEquals = (
  configuredToken: string,
  presented: string | null,
): boolean => {
  if (!configuredToken || !presented) {
    return false;
  }
  const expected = createHash("sha256").update(configuredToken).digest();
  const provided = createHash("sha256").update(presented).digest();
  return timingSafeEqual(provided, expected);
};

export const isSu = tokenEquals;

export type SuVariables = { su: boolean };
