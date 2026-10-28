import type { MiddlewareHandler } from "hono";

import { config } from "../lib/config";
import { isSu, type SuVariables } from "../lib/su";

const su: MiddlewareHandler<{ Variables: SuVariables }> = async (c, next) => {
  c.set(
    "su",
    isSu(config.X_2PM_WEB_SU_TOKEN, c.req.raw.headers.get("x-su-token")),
  );
  await next();
};

export default () => su;
