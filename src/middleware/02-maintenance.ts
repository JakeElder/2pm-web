import type { MiddlewareHandler } from "hono";

import { runtimeConfig } from "../lib/runtime-config";

// Runs before session middleware so maintenance responses never mint sessions.
const OPEN_PATHS = new Set([
  "/healthz",
  "/statusz",
  "/api/stream-connections",
  "/api/runtime-config",
]);

const maintenance: MiddlewareHandler = async (c, next) => {
  if (OPEN_PATHS.has(c.req.path) || !runtimeConfig.get("maintenance-mode")) {
    return next();
  }
  c.header("Retry-After", "60");
  return c.text("maintenance", 503);
};

export default () => maintenance;
