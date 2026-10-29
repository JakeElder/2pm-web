import { EmailCollector } from "../components/client/EmailCollector";
import { RxClaim } from "../components/client/RxClaim";
import { RuntimeConfig } from "../components/server/RuntimeConfig";
import { config } from "../lib/config";

/** Dynamic rendering preserves session middleware before this page. */
export const getConfig = () => ({ render: "dynamic" as const });

export default function HomePage() {
  return (
    <>
      <RuntimeConfig />
      <EmailCollector
        capApiEndpoint={
          config.EMAIL_CAP_ENABLED ? config.CAP_API_ENDPOINT : undefined
        }
      />
      <RxClaim
        capApiEndpoint={
          config.EMAIL_CAP_ENABLED ? config.CAP_API_ENDPOINT : undefined
        }
      />
    </>
  );
}
