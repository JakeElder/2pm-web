import { Suspense } from "react";

import { EmailCollector as ClientEmailCollector } from "../components/client/EmailCollector";
import { HeartCounter as ClientHeartCounter } from "../components/client/HeartCounter";
import { I18nProvider } from "../components/I18nProvider";
import { EmailCollector } from "../components/server/EmailCollector";
import { GetInvolved } from "../components/server/GetInvolved";
import { HeartCounter } from "../components/server/HeartCounter";
import { LocaleSelector } from "../components/client/LocaleSelector";
import {
  StreamChannelProvider,
  StreamDotEq,
} from "../components/client/StreamChannel";
import { RuntimeConfig } from "../components/server/RuntimeConfig";
import { Body } from "../components/ui/Body";
import { Footer } from "../components/ui/Footer";
import { Header } from "../components/ui/Header";
import { Hero } from "../components/ui/Hero";
import { Layout } from "../components/ui/Layout";
import { Logo } from "../components/ui/Logo";
import { MakeItLoud } from "../components/ui/MakeItLoud";
import { PrivacyPolicy } from "../components/ui/PrivacyPolicy";
import { config } from "../lib/config";
import { selectStreamHost } from "../lib/stream-fleet";
import { messages } from "../lib/i18n/messages";
import { getLocale } from "../lib/i18n/request";
import { kvSnapshot } from "../lib/kv";

export const getConfig = () => ({ render: "dynamic" as const });

export default async function HomePage() {
  const locale = getLocale();
  const streamSeed = selectStreamHost() ?? config.STREAM_URL;

  return (
    <I18nProvider locale={locale} resources={messages}>
    <StreamChannelProvider baseUrl={streamSeed}>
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
            <StreamDotEq />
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
          <MakeItLoud initialValue={kvSnapshot("connections")} />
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
    </StreamChannelProvider>
    </I18nProvider>
  );
}
