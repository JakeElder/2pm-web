import type { ReactNode } from "react";
import { ErrorBoundary } from "waku/router/client";

import lightWoff2 from "../assets/fonts/gt-cinetype-light.woff2";
import regularWoff2 from "../assets/fonts/gt-cinetype-regular.woff2";

export default function RootElement({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary>
      <html lang="en">
        <head>
          <title>2pm</title>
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
        <body>{children}</body>
      </html>
    </ErrorBoundary>
  );
}

export const getConfig = () => ({ render: "static" as const });
