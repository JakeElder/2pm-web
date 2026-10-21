import { createHash, timingSafeEqual } from "node:crypto";

const token = process.env.X_2PM_SU_TOKEN;
const expected = token ? createHash("sha256").update(token).digest() : null;

export const isSu = (headers: Headers): boolean => {
  if (!expected) return false;
  const provided = createHash("sha256")
    .update(headers.get("x-su-token") ?? "")
    .digest();
  return timingSafeEqual(provided, expected);
};

export type SuVariables = { su: boolean };
