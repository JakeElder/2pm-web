import { Suspense } from "react";

import { DotEq } from "../components/client/DotEq";
import { EmailCollector as ClientEmailCollector } from "../components/client/EmailCollector";
import { LocaleSelector } from "../components/client/LocaleSelector";
import { StreamConnectionsCount } from "../components/client/StreamConnectionsCount";
import { EmailCollector } from "../components/server/EmailCollector";
import { GetInvolved } from "../components/server/GetInvolved";
import { RuntimeConfig } from "../components/server/RuntimeConfig";
import { Body } from "../components/ui/Body";
import { Footer } from "../components/ui/Footer";
import { Header } from "../components/ui/Header";
import { Hero } from "../components/ui/Hero";
import { Layout } from "../components/ui/Layout";
import { PrivacyPolicy } from "../components/ui/PrivacyPolicy";
// import { StatementSection } from "../components/ui/StatementSection";
import { SvgLogo } from "../components/ui/SvgLogo";
import { config } from "../lib/config";
import { messages } from "../lib/i18n/messages";
import { getLocale } from "../lib/i18n/request";
import { kvSnapshot } from "../lib/kv";

/** Dynamic rendering streams the shell before email hydration resolves. */
export const getConfig = () => ({ render: "dynamic" as const });

export default function HomePage() {
  const locale = getLocale();

  return (
    <Layout>
      <Header>
        <SvgLogo />
        <StreamConnectionsCount
          initialValue={kvSnapshot("connections")}
          streamUrl={config.STREAM_URL}
        />
        <DotEq streamUrl={config.STREAM_URL} />
      </Header>
      <Body>
        <RuntimeConfig />
        <Hero />
        <Suspense
          fallback={
            <ClientEmailCollector
              disabled
              initialState={{
                state: "idle",
                address: "",
                verificationState: "idle",
                resendInSeconds: 0,
              }}
              copy={messages[locale]}
            />
          }
        >
          <EmailCollector
            capApiEndpoint={
              config.CAP_SECRET ? config.CAP_API_ENDPOINT : undefined
            }
            copy={messages[locale]}
          />
        </Suspense>
        <GetInvolved />
        <PrivacyPolicy />
      </Body>
      <Footer>
        <SvgLogo small />
        <LocaleSelector locale={locale} />
      </Footer>
    </Layout>
  );
}
