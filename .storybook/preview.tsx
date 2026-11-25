import "../src/globals.css";

import type { Preview } from "@storybook/react-vite";

import { I18nProvider } from "../src/components/I18nProvider";
import ThemeProvider from "../src/components/ui/ThemeProvider";
import { messages } from "../src/lib/i18n/messages";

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
        <I18nProvider locale="en" resources={{ en: messages.en }}>
          <Story />
        </I18nProvider>
      </ThemeProvider>
    ),
  ],
};

export default preview;
