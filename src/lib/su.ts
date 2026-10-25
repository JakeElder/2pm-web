import { createHash, timingSafeEqual } from "node:crypto";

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
