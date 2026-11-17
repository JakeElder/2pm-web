import { defineConfig } from "@playwright/test";

import {
  APP_PORT,
  EMAIL_EVENTS_PORT,
  PRODUCER_PORT,
  RUNTIME_CONFIG_FILE,
} from "./e2e/constants";

const appUrl = `http://localhost:${APP_PORT}`;

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  workers: 1,
  use: {
    baseURL: appUrl,
    browserName: "chromium",
    headless: true,
  },
  webServer: {
    command: "bun run dev",
    url: `${appUrl}/healthz`,
    reuseExistingServer: false,
    env: {
      PORT: String(APP_PORT),
      EMAIL_EVENTS_PORT: String(EMAIL_EVENTS_PORT),
      MAIL_PRODUCER_URL: `http://127.0.0.1:${PRODUCER_PORT}`,
      RUNTIME_CONFIG_FILE,
      CAP_SECRET: "",
      // Local dev Valkey; pub/sub and counter degrade to logged errors without it.
      VALKEY_DSN: "valkey://127.0.0.1:6379/0",
      // Fast safety reconciliation keeps email e2e independent of pub/sub delivery.
      EMAIL_EVENTS_RECONCILE_INTERVAL_MS: "1000",
      EMAIL_RESEND_COOLDOWN_MS: "1000",
    },
  },
});
