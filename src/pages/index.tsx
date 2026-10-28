import { EmailCollector } from "../components/client/EmailCollector";
import { I18nProvider } from "../components/I18nProvider";
import { RuntimeConfig } from "../components/server/RuntimeConfig";
import { messages } from "../lib/i18n/messages";
import { getLocale } from "../lib/i18n/request";

export const getConfig = () => ({ render: "dynamic" as const });

export default function HomePage() {
  const locale = getLocale();
  return (
    <I18nProvider locale={locale} resources={messages}>
      <RuntimeConfig />
      <EmailCollector />
    </I18nProvider>
  );
}
