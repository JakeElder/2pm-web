import { SpanStatusCode } from "@opentelemetry/api";
import { unstable_getRequest } from "waku/router/server";

import { config } from "../lib/config";
import { logFailure } from "../lib/failure";
import { tracer } from "../lib/otel";
import { isSu } from "../lib/su";
import { type SignedClaim, Teller } from "../lib/teller";

// must stay dynamic: static (SSG) pages are served as assets before
// src/middleware runs, bypassing the auth gate
export const getConfig = () => ({ render: "dynamic" as const });

export default async function HomePage() {
  const su = isSu(
    config.X_2PM_WEB_SU_TOKEN,
    unstable_getRequest().headers.get("x-su-token"),
  );

  if (!su) {
    return null;
  }

  return tracer.startActiveSpan("email.claim", async (span) => {
    let payload: SignedClaim | { error: string };
    try {
      payload = await Teller.claimSigned(
        {
          tellerUrl: config.TELLER_URL,
          rootsUrl: config.SCTK_VERIFY_ROOT_JSON_URL,
          rootsPat: config.SCTK_VERIFY_GITHUB_PAT,
        },
        Buffer.from(config.X_2PM_WEB_PRIVATE_KEY_B64, "base64").toString(),
      );
    } catch (err) {
      span.recordException(err as Error);
      span.setStatus({ code: SpanStatusCode.ERROR });
      logFailure(err);
      payload = { error: "claim failed" };
    } finally {
      span.end();
    }

    return <pre>{JSON.stringify(payload, null, 2)}</pre>;
  });
}
