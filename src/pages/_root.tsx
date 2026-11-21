import type { ReactNode } from "react";

import lightWoff2 from "../assets/fonts/gt-cinetype-light.woff2";
import regularWoff2 from "../assets/fonts/gt-cinetype-regular.woff2";
import { GlobalErrorBoundary } from "../components/client/GlobalErrorBoundary";
import { I18nProvider } from "../components/I18nProvider";
import ThemeProvider from "../components/ui/ThemeProvider";
import { messages } from "../lib/i18n/messages";
import { getLocale } from "../lib/i18n/request";

export default function RootElement({ children }: { children: ReactNode }) {
  const locale = getLocale();
  return (
    <html lang="en">
      <head>
        <title>2PM</title>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link
          rel="preload"
          href={lightWoff2}
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href={regularWoff2}
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body>
        <ThemeProvider>
          <I18nProvider
            locale={locale}
            resources={{ en: messages.en, [locale]: messages[locale] }}
          >
            <GlobalErrorBoundary>{children}</GlobalErrorBoundary>
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}

export const getConfig = () => ({ render: "static" as const });
