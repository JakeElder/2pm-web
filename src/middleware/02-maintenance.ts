import type { MiddlewareHandler } from "hono";
import { isMaintenanceMode } from "../lib/maintenance";

const OPEN_PATHS = new Set(["/healthz"]);

const maintenance: MiddlewareHandler = async (c, next) => {
  if (OPEN_PATHS.has(c.req.path) || !isMaintenanceMode()) return next();
  c.header("Retry-After", "60");
  return c.text("maintenance", 503);
};

export default () => maintenance;
