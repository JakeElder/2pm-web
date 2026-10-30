import { EmailCollector } from "../components/client/EmailCollector";
import { RxClaim } from "../components/client/RxClaim";
import { I18nProvider } from "../components/I18nProvider";
import { LocaleSwitcher } from "../components/server/LocaleSwitcher";
import { RuntimeConfig } from "../components/server/RuntimeConfig";
import { config } from "../lib/config";
import { messages } from "../lib/i18n/messages";
import { getLocale } from "../lib/i18n/request";

export const getConfig = () => ({ render: "dynamic" as const });

export default function HomePage() {
  const locale = getLocale();
  return (
    <I18nProvider locale={locale} resources={messages}>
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
      <LocaleSwitcher />
    </I18nProvider>
  );
}
