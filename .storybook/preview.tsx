import "../src/globals.css";

import type { Preview } from "@storybook/react-vite";

import ThemeProvider from "../src/components/ui/ThemeProvider";

const preview: Preview = {
  parameters: {
    layout: "fullscreen",
  },
  globalTypes: {
    theme: {
      name: "Theme",
      description: "Component color theme",
      toolbar: {
        icon: "circlehollow",
        items: ["dark", "light"],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: {
    theme: "light",
  },
  decorators: [
    (Story, context) => (
      <ThemeProvider
        theme={context.globals.theme === "light" ? "light" : "dark"}
      >
        <Story />
      </ThemeProvider>
    ),
  ],
};

export default preview;
