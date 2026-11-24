import { Suspense } from "react";

import { HeartCounter as ClientHeartCounter } from "../components/client/HeartCounter";
import { LocaleSelector } from "../components/client/LocaleSelector";
import {
  StreamChannelProvider,
  StreamDotEq,
} from "../components/client/StreamChannel";
import { EmailCollector } from "../components/server/EmailCollector";
import { GetInvolved } from "../components/server/GetInvolved";
import { HeartCounter } from "../components/server/HeartCounter";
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
import { languageOptions } from "../lib/i18n/locale-options";
import { getCountry, getLocale } from "../lib/i18n/request";
import { selectStreamHost } from "../lib/stream-fleet";

/** Dynamic rendering streams the shell before email hydration resolves. */
export const getConfig = () => ({ render: "dynamic" as const });

export default async function HomePage() {
  const locale = getLocale();
  const country = getCountry();
  const streamSeed = selectStreamHost();

  return (
    <>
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
            <EmailCollector
              capApiEndpoint={
                config.CAP_SECRET ? config.CAP_API_ENDPOINT : undefined
              }
            />
            <GetInvolved />
            <PrivacyPolicy />
          </Body>
          <MakeItLoud
            capApiEndpoint={
              config.CAP_SECRET ? config.CAP_API_ENDPOINT : undefined
            }
          />
          <Footer>
            <Logo
              style={{
                display: "block",
                width: "auto",
                height: "10px",
                color: "var(--subtext0)",
              }}
            />
            <Suspense
              fallback={<ClientHeartCounter hearted={false} disabled />}
            >
              <HeartCounter />
            </Suspense>
            <LocaleSelector
              locale={locale}
              options={languageOptions}
              country={country}
            />
          </Footer>
        </Layout>
      </StreamChannelProvider>
    </>
  );
}
