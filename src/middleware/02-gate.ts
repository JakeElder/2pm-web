import type { MiddlewareHandler } from "hono";
import type { SuVariables } from "../lib/su";

const OPEN_PATHS = new Set(["/healthz"]);

const gate: MiddlewareHandler<{ Variables: SuVariables }> = async (c, next) => {
  if (OPEN_PATHS.has(c.req.path) || c.get("su")) return next();
  return c.body(null, 200);
};

export default () => gate;
