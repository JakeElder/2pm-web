import type { StorybookConfig } from "@storybook/react-vite";

const config: StorybookConfig = {
  framework: "@storybook/react-vite",
  stories: ["../src/components/ui/**/*.stories.@(ts|tsx)"],
  typescript: {
    reactDocgen: "react-docgen",
  },
  viteFinal: async (config) => ({
    ...config,
    css: {
      ...config.css,
      modules: {
        ...config.css?.modules,
        generateScopedName: "[folder]-[local]-[hash:base64:4]",
      },
    },
    optimizeDeps: {
      ...config.optimizeDeps,
      include: [...(config.optimizeDeps?.include ?? []), "react", "react-dom"],
    },
  }),
};

export default config;
