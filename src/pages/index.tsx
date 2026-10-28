import { EmailCollector } from "../components/client/EmailCollector";
import { RuntimeConfig } from "../components/server/RuntimeConfig";
import { config } from "../lib/config";

// must stay dynamic: static (SSG) pages are served as assets before
// src/middleware runs, bypassing session ensure
export const getConfig = () => ({ render: "dynamic" as const });

export default function HomePage() {
  return (
    <>
      <RuntimeConfig />
      <EmailCollector
        capApiEndpoint={
          config.EMAIL_CAP_ENABLED ? config.CAP_API_ENDPOINT : undefined
        }
      />
    </>
  );
}
