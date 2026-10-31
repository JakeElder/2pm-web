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
import { PrivacyPolicy } from "../components/ui/PrivacyPolicy";
import { SvgLogo } from "../components/ui/SvgLogo";
import { config } from "../lib/config";
import { db } from "../lib/db";
import { EmailDelivery } from "../lib/email-delivery";
import { messages } from "../lib/i18n/messages";
import { getLocale } from "../lib/i18n/request";
import { getRequestSessionId } from "../lib/session-request";

export const getConfig = () => ({ render: "dynamic" as const });

export default async function HomePage() {
  const locale = getLocale();
  const sessionId = getRequestSessionId();
  const initialEmail = sessionId
    ? await EmailDelivery.latestForSession(db, sessionId)
    : null;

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
            initialState={
              initialEmail
                ? {
                    state: initialEmail.state,
                    address: initialEmail.address,
                    verificationState: initialEmail.verificationState,
                  }
                : { state: "idle", address: "", verificationState: "idle" }
            }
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
          <SvgLogo small />
          <LocaleSwitcher />
        </Footer>
      </Layout>
    </I18nProvider>
  );
}
