import { Suspense } from "react";

import { DotEq } from "../components/client/DotEq";
import { EmailCollector as ClientEmailCollector } from "../components/client/EmailCollector";
import { HeartCounter as ClientHeartCounter } from "../components/client/HeartCounter";
import { I18nProvider } from "../components/I18nProvider";
import { EmailCollector } from "../components/server/EmailCollector";
import { GetInvolved } from "../components/server/GetInvolved";
import { HeartCounter } from "../components/server/HeartCounter";
import { LocaleSelector } from "../components/client/LocaleSelector";
import { StreamConnectionsCount } from "../components/client/StreamConnectionsCount";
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
import { kvSnapshot } from "../lib/kv";

export const getConfig = () => ({ render: "dynamic" as const });

export default function HomePage() {
  const locale = getLocale();

  return (
    <I18nProvider locale={locale} resources={messages}>
      <Layout>
        <Header>
          <Logo
            style={{
              display: "block",
              width: "auto",
              height: "16px",
              color: "var(--subtext0)",
            }}
          />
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
              />
            }
          >
            <EmailCollector
              capApiEndpoint={
                config.CAP_SECRET ? config.CAP_API_ENDPOINT : undefined
              }
            />
          </Suspense>
          <GetInvolved />
          <PrivacyPolicy />
        </Body>
        <Footer>
          <Logo
            style={{
              display: "block",
              width: "auto",
              height: "10px",
              color: "var(--subtext0)",
            }}
          />
          <Suspense fallback={<ClientHeartCounter hearted={false} disabled />}>
            <HeartCounter />
          </Suspense>
          <LocaleSelector locale={locale} />
        </Footer>
      </Layout>
    </I18nProvider>
  );
}
