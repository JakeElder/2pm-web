import { defineConfig } from "waku/config";

export default defineConfig({
  vite: {
    clearScreen: false,
    base: process.env.ASSET_BASE_URL ?? "/",
    build: {
      sourcemap: process.env.BUILD_SOURCEMAPS === "true",
    },
    css: {
      modules: {
        generateScopedName: "[folder]-[local]-[hash:base64:4]",
      },
    },
    resolve: {
      dedupe: ["react", "react-dom"],
    },
    server: {
      allowedHosts:
        process.env.WAKU_ALLOWED_HOSTS?.split(",").filter(Boolean) ?? [],
    },
  },
});
