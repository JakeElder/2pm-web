import type { MiddlewareHandler } from "hono";
import { isSu, type SuVariables } from "../lib/su";

const su: MiddlewareHandler<{ Variables: SuVariables }> = async (c, next) => {
  c.set("su", isSu(c.req.raw.headers));
  await next();
};

export default () => su;
