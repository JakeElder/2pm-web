import { EmailCollector } from "../components/client/EmailCollector";
import { RxClaim } from "../components/client/RxClaim";
import { LocaleSwitcher } from "../components/server/LocaleSwitcher";
import { RuntimeConfig } from "../components/server/RuntimeConfig";
import { config } from "../lib/config";
import { messages } from "../lib/i18n/messages";
import { getLocale } from "../lib/i18n/request";

/** Dynamic rendering preserves session middleware before this page. */
export const getConfig = () => ({ render: "dynamic" as const });

export default function HomePage() {
  const locale = getLocale();

  return (
    <>
      <RuntimeConfig />
      <EmailCollector
        capApiEndpoint={
          config.EMAIL_CAP_ENABLED ? config.CAP_API_ENDPOINT : undefined
        }
        copy={messages[locale]}
      />
      <RxClaim
        capApiEndpoint={
          config.EMAIL_CAP_ENABLED ? config.CAP_API_ENDPOINT : undefined
        }
      />
      <LocaleSwitcher />
    </>
  );
}
