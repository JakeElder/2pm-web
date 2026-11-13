import { CapProtection } from "../../../lib/cap-protection";
import { config } from "../../../lib/config";
import { RateLimitProtection } from "../../../lib/rate-limit-protection";
import { handleRxClaimRequest } from "../../../lib/rx-claim-request";
import { Teller } from "../../../lib/teller";

export const POST = async (req: Request) =>
  handleRxClaimRequest(req, {
    source: {
      tellerUrl: config.TELLER_URL,
      rootsUrl: config.SCTK_VERIFY_ROOT_JSON_URL,
      rootsPat: config.SCTK_VERIFY_GITHUB_PAT,
    },
    checkCap: CapProtection.check,
    protect: (req) => RateLimitProtection.check(req, "api.rx-claims"),
    claim: (source) =>
      Teller.claimSigned(
        source,
        Buffer.from(config.PGP_CLEARSIGN_PRIVATE_KEY_B64, "base64").toString(),
      ),
  });
