import type { MiddlewareHandler } from "hono";

import type { SuVariables } from "../lib/su";

// Gate is open pre-launch by design: every request proceeds. 01-su still
// tags each request with `su` for 00-log; at launch this returns
// c.body(null, 200) for non-su requests outside a small OPEN_PATHS set.
const gate: MiddlewareHandler<{ Variables: SuVariables }> = async (c, next) => {
  return next();
};

export default () => gate;
