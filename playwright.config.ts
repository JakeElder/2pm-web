import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  use: {
    baseURL: "http://localhost:3000",
    browserName: "chromium",
    headless: true,
  },
  webServer: {
    command: "bun run dev",
    url: "http://localhost:3000/healthz",
    reuseExistingServer: !process.env.CI,
  },
});
