import { defineConfig } from "waku/config";

export default defineConfig({
  vite: {
    clearScreen: false,
    base: process.env.ASSET_BASE_URL ?? "/",
  },
});
