import { DotEq } from "../components/client/DotEq";
import { I18nProvider } from "../components/I18nProvider";
import { EmailCollector } from "../components/server/EmailCollector";
import { GetInvolved } from "../components/server/GetInvolved";
import { LocaleSwitcher } from "../components/server/LocaleSwitcher";
import { RuntimeConfig } from "../components/server/RuntimeConfig";
import { Body } from "../components/ui/Body";
import { Footer } from "../components/ui/Footer";
import { Header } from "../components/ui/Header";
import { Hero } from "../components/ui/Hero";
import { Layout } from "../components/ui/Layout";
import { PrivacyPolicy } from "../components/ui/PrivacyPolicy";
import { SvgLogo } from "../components/ui/SvgLogo";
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
          <SvgLogo />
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
          <GetInvolved />
          <PrivacyPolicy />
        </Body>
        <Footer>
          <SvgLogo small />
          <LocaleSwitcher />
        </Footer>
      </Layout>
    </I18nProvider>
  );
}
