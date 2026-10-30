import arcjet, { type ArcjetMode, protectSignup } from "@arcjet/node";

import { protectRequest } from "./arcjet";
import { config } from "./config";
import { Logger } from "./log";

const mode: ArcjetMode = config.ARCJET_MODE === "DRY_RUN" ? "DRY_RUN" : "LIVE";
const proxies = config.ARCJET_PROXIES.split(",")
  .map((proxy) => proxy.trim())
  .filter((proxy) => proxy.length > 0);

const submissionProtection = config.ARCJET_KEY
  ? arcjet({
      key: config.ARCJET_KEY,
      proxies,
      rules: [
        protectSignup({
          email: {
            mode,
            deny: ["DISPOSABLE", "INVALID", "NO_MX_RECORDS"],
          },
          bots: {
            mode,
            allow: [],
          },
          rateLimit: {
            mode,
            characteristics: ["ip.src"],
            interval: 600,
            max: 5,
          },
        }),
      ],
    })
  : undefined;

/** Signup Arcjet gate; an absent key leaves the route unchanged. */
export class EmailProtection {
  static async checkSubmission(
    req: Request,
    email: string,
  ): Promise<Response | null> {
    const outcome = await protectRequest(
      submissionProtection,
      req,
      "email-addresses.request-code",
      { email },
    );
    if (outcome.status !== "denied") {
      return null;
    }
    const decision = outcome.decision;
    if (decision.reason.isRateLimit()) {
      Logger.event("email.submission.rejected", {
        reason: "arcjet_rate_limited",
      });
      return new Response("too many requests", { status: 429 });
    }
    if (decision.reason.isEmail()) {
      Logger.event("email.submission.rejected", {
        reason: "arcjet_email",
      });
      return new Response("email address rejected", { status: 400 });
    }
    Logger.event("email.submission.rejected", { reason: "arcjet_bot" });
    return new Response("submission rejected", { status: 403 });
  }
}
