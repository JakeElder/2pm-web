import { defineConfig } from "waku/config";

export default defineConfig({
  vite: {
    clearScreen: false,
    environments: {
      rsc: { build: { rollupOptions: { external: ["bun"] } } },
    },
  },
});
