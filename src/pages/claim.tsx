import { SpanStatusCode } from "@opentelemetry/api";
import { unstable_getRequest } from "waku/router/server";

import { config } from "../lib/config";
import { logFailure } from "../lib/failure";
import { t } from "../lib/i18n/t";
import { tracer } from "../lib/otel";
import { isSu } from "../lib/su";
import { type SignedClaim, Teller } from "../lib/teller";

/** Dynamic rendering preserves the auth middleware before this page. */
export const getConfig = () => ({ render: "dynamic" as const });

export default async function HomePage() {
  const su = isSu(
    config.SU_AUTH_TOKEN,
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
        Buffer.from(config.PGP_CLEARSIGN_PRIVATE_KEY_B64, "base64").toString(),
      );
    } catch (err) {
      span.recordException(err as Error);
      span.setStatus({ code: SpanStatusCode.ERROR });
      logFailure(err);
      payload = { error: t("home.error.claim-failed") };
    } finally {
      span.end();
    }

    return <pre>{JSON.stringify(payload, null, 2)}</pre>;
  });
}
