import arcjet, {
  type ArcjetMode,
  detectBot,
  slidingWindow,
} from "@arcjet/node";

import { protectRequest } from "./arcjet";
import { config } from "./config";
import { t } from "./i18n/t";
import { Logger } from "./log";

const mode: ArcjetMode = config.ARCJET_MODE === "DRY_RUN" ? "DRY_RUN" : "LIVE";
const proxies = config.ARCJET_PROXIES.split(",")
  .map((proxy) => proxy.trim())
  .filter((proxy) => proxy.length > 0);

const claimProtection = config.ARCJET_KEY
  ? arcjet({
      key: config.ARCJET_KEY,
      proxies,
      rules: [
        detectBot({ mode, allow: [] }),
        slidingWindow({
          mode,
          characteristics: ["ip.src"],
          interval: 60,
          max: 10,
        }),
      ],
    })
  : undefined;

export class RxClaimProtection {
  static async check(req: Request): Promise<Response | null> {
    const outcome = await protectRequest(claimProtection, req, "api.rx-claims");
    if (outcome.status !== "denied") {
      return null;
    }
    const decision = outcome.decision;
    if (decision.reason.isRateLimit()) {
      Logger.event("rx.claim.rejected", {
        reason: "arcjet_rate_limited",
      });
      return new Response(t("rx-claim.error.too-many-requests"), {
        status: 429,
      });
    }
    Logger.event("rx.claim.rejected", { reason: "arcjet_denied" });
    return new Response(t("rx-claim.error.claim-rejected"), { status: 403 });
  }
}
