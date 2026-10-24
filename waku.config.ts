import { defineConfig } from "waku/config";

export default defineConfig({
  vite: {
    clearScreen: false,
    environments: {
      // build bundles with noExternal:true; "bun" is a runtime builtin
      // and must stay an external import in the rsc output
      rsc: { build: { rollupOptions: { external: ["bun"] } } },
    },
  },
});
