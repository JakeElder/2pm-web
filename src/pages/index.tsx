import { DotEq } from "../components/client/DotEq";
import { EmailCollector } from "../components/client/EmailCollector";
import { RxClaim } from "../components/client/RxClaim";
import { I18nProvider } from "../components/I18nProvider";
import { LocaleSwitcher } from "../components/server/LocaleSwitcher";
import { RuntimeConfig } from "../components/server/RuntimeConfig";
import { Body } from "../components/ui/Body";
import { Footer } from "../components/ui/Footer";
import { Header } from "../components/ui/Header";
import { Hero } from "../components/ui/Hero";
import { Layout } from "../components/ui/Layout";
import { Logo } from "../components/ui/Logo";
import { PrivacyPolicy } from "../components/ui/PrivacyPolicy";
import { config } from "../lib/config";
import { messages } from "../lib/i18n/messages";
import { getLocale } from "../lib/i18n/request";

export const getConfig = () => ({ render: "dynamic" as const });

export default function HomePage() {
  const locale = getLocale();

  return (
    <I18nProvider locale={locale} resources={messages}>
      <Layout>
        <Header>
          <Logo />
          <DotEq />
        </Header>
        <Body>
          <RuntimeConfig />
          <Hero />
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
          <PrivacyPolicy />
        </Body>
        <Footer>
          <Logo small />
          <LocaleSwitcher />
        </Footer>
      </Layout>
    </I18nProvider>
  );
}
