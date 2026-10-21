import { createHash, timingSafeEqual } from "node:crypto";
import { config } from "./config";

const expected = createHash("sha256").update(config.X_2PM_SU_TOKEN).digest();

export const isSu = (headers: Headers): boolean => {
  const provided = createHash("sha256")
    .update(headers.get("x-su-token") ?? "")
    .digest();
  return timingSafeEqual(provided, expected);
};

export type SuVariables = { su: boolean };
