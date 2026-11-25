import { Suspense } from "react";

import homeVideoUrl from "../assets/home-video.mp4?url";
import { HeartCounter as ClientHeartCounter } from "../components/client/HeartCounter";
import { LocaleSelector } from "../components/client/LocaleSelector";
import {
  StreamChannelProvider,
  StreamDotEq,
} from "../components/client/StreamChannel";
import { I18nProvider } from "../components/I18nProvider";
import { EmailCollector } from "../components/server/EmailCollector";
import { GetInvolved } from "../components/server/GetInvolved";
import { HeartCounter } from "../components/server/HeartCounter";
import { Hero } from "../components/server/Hero";
import { PrivacyPolicy } from "../components/server/PrivacyPolicy";
import { RuntimeConfig } from "../components/server/RuntimeConfig";
import { Body } from "../components/ui/Body";
import { Footer } from "../components/ui/Footer";
import { Header } from "../components/ui/Header";
import { Layout } from "../components/ui/Layout";
import { Logo } from "../components/ui/Logo";
import { MakeItLoud } from "../components/ui/MakeItLoud";
import { VideoLoop } from "../components/ui/VideoLoop";
import { config } from "../lib/config";
import { languageOptions } from "../lib/i18n/locale-options";
import { messages } from "../lib/i18n/messages";
import { getCountry, getLocale } from "../lib/i18n/request";
import { t } from "../lib/i18n/t";
import { selectStreamHost } from "../lib/stream-fleet";

/** Dynamic rendering streams the shell before email hydration resolves. */
export const getConfig = () => ({ render: "dynamic" as const });

export default async function HomePage() {
  const locale = getLocale();
  const country = getCountry();
  const streamSeed = selectStreamHost();

  return (
    <I18nProvider
      locale={locale}
      resources={{ en: messages.en, [locale]: messages[locale] }}
    >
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
            <VideoLoop
              src={homeVideoUrl}
              quote={t("home.video.quote", locale)}
              attribution={t("home.video.quote-attribution", locale)}
            />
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
    </I18nProvider>
  );
}
