import type { MiddlewareHandler } from "hono";
import {
  unstable_formatRscUrl as formatRscUrl,
  unstable_parseRequest as parseRequest,
} from "waku/minimal/server";

import { runtimeConfig } from "../lib/runtime-config";
import type { SuVariables } from "../lib/su";

const OPEN_PATHS = new Set(["/maintenance", "/healthz", "/statusz"]);
const PUBLIC_FILES = new Set(["/favicon.svg"]);
const ROOT_RSC_PATH = "R/_root";
const MAINTENANCE_RSC_PATH = "R/maintenance";

const isPublicAsset = (path: string) =>
  PUBLIC_FILES.has(path) || path.startsWith("/assets/");

const gate: MiddlewareHandler<{ Variables: SuVariables }> = async (c, next) => {
  if (!runtimeConfig.get("su-gate-enabled")) {
    return next();
  }
  c.header("Cache-Control", "private, no-store");
  if (c.get("su")) {
    return next();
  }

  const request = parseRequest(c.req.raw);
  if (
    (c.req.method === "GET" || c.req.method === "HEAD") &&
    (isPublicAsset(c.req.path) ||
      (request?.type === "http" && OPEN_PATHS.has(request.pathname)) ||
      (request?.type === "rsc" && request.rscPath === MAINTENANCE_RSC_PATH))
  ) {
    return next();
  }

  if (
    !request ||
    request.type === "call" ||
    (c.req.method !== "GET" && c.req.method !== "HEAD") ||
    (request.type === "http" && request.pathname !== "/") ||
    (request.type === "rsc" && request.rscPath !== ROOT_RSC_PATH)
  ) {
    return c.text("forbidden", 403);
  }

  const url =
    request.type === "rsc"
      ? formatRscUrl(MAINTENANCE_RSC_PATH, c.req.url)
      : new URL("/maintenance", c.req.url);
  url.search = request.type === "rsc" ? "?query=" : "";
  c.req.raw = new Request(url, c.req.raw);
  c.req.path = url.pathname;
  return next();
};

export default () => gate;
