import { unstable_getRequest } from "waku/router/server";
import { config } from "../lib/config";
import { Teller, type SignedClaim } from "../lib/teller";
import { isSu } from "../lib/su";
import { Logger } from "../lib/log";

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
    Logger.error({ err: String(err) }, "claim failed", "claim.failed");
    payload = { error: "claim failed" };
  }

  return <pre>{JSON.stringify(payload, null, 2)}</pre>;
}
