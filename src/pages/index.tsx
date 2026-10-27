import { EmailCollector } from "../components/EmailCollector";
import { I18nProvider } from "../components/I18nProvider";
import { messages } from "../lib/i18n/messages";
import { getLocale } from "../lib/i18n/request";

export const getConfig = () => ({ render: "dynamic" as const });

export default function HomePage() {
  const locale = getLocale();
  return (
    <I18nProvider locale={locale} resources={messages}>
      <EmailCollector />
    </I18nProvider>
  );
}
