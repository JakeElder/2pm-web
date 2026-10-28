import type { MiddlewareHandler } from "hono";

import type { SuVariables } from "../lib/su";

const gate: MiddlewareHandler<{ Variables: SuVariables }> = async (c, next) => {
  return next();
};

export default () => gate;
