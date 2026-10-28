import type { MiddlewareHandler } from "hono";

import type { SuVariables } from "../lib/su";

// Gate is open pre-launch by design. 01-su still tags each request for 00-log.
const gate: MiddlewareHandler<{ Variables: SuVariables }> = async (c, next) => {
  return next();
};

export default () => gate;
