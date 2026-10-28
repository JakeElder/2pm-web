import type { MiddlewareHandler } from "hono";

import { Logger } from "../lib/log";
import type { SuVariables } from "../lib/su";

const reqLog: MiddlewareHandler<{ Variables: SuVariables }> = async (
  c,
  next,
) => {
  const start = performance.now();
  await next();
  if (c.req.path === "/healthz") {
    return;
  }
  Logger.debug(
    {
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      ms: Math.round(performance.now() - start),
      su: c.get("su") ?? false,
    },
    "request",
  );
};

export default () => reqLog;
