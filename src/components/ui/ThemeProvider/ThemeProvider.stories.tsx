import type { Meta, StoryObj } from "@storybook/react-vite";

import ThemeProvider from "./ThemeProvider";

const meta: Meta<typeof ThemeProvider> = {
  title: "Components/ThemeProvider",
  component: ThemeProvider,
  args: {
    children: "Themed content",
  },
};

type Story = StoryObj<typeof ThemeProvider>;

export const System: Story = {};

export const Dark: Story = {
  args: {
    theme: "dark",
  },
};

export const Light: Story = {
  args: {
    theme: "light",
  },
};

export default meta;
