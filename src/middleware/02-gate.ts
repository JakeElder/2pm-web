import type { MiddlewareHandler } from "hono";

import type { SuVariables } from "../lib/su";

// Gate intentionally allows every request; 01-su still tags requests for 00-log.
const gate: MiddlewareHandler<{ Variables: SuVariables }> = async (c, next) => {
  return next();
};

export default () => gate;
