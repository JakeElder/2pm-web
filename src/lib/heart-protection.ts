import arcjet, { type ArcjetMode, fixedWindow } from "@arcjet/node";

import { protectRequest } from "./arcjet";
import { config } from "./config";
import { Logger } from "./log";

const mode: ArcjetMode = config.ARCJET_MODE === "DRY_RUN" ? "DRY_RUN" : "LIVE";
const proxies = config.ARCJET_PROXIES.split(",")
  .map((proxy) => proxy.trim())
  .filter((proxy) => proxy.length > 0);

const clickProtection = config.ARCJET_KEY
  ? arcjet({
      key: config.ARCJET_KEY,
      proxies,
      rules: [fixedWindow({ mode, max: 10, window: "1m" })],
    })
  : undefined;

/** Heart Arcjet gate; an absent key leaves the route unchanged. */
export class HeartProtection {
  static async checkClick(req: Request): Promise<Response | null> {
    const outcome = await protectRequest(clickProtection, req, "hearts.click");
    if (outcome.status !== "denied") {
      return null;
    }
    Logger.event("hearts.click.rejected", { reason: "arcjet_rate_limited" });
    return new Response("too many requests", { status: 429 });
  }
}
