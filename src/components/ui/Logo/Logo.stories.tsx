import type { Meta, StoryObj } from "@storybook/react-vite";

import { Logo } from "./Logo";

const meta: Meta<typeof Logo> = {
  title: "Components/Logo",
  component: Logo,
};

type Story = StoryObj<typeof Logo>;

export const Default: Story = {
  args: {
    style: {
      display: "block",
      width: "auto",
      height: "16px",
      color: "var(--subtext0)",
    },
  },
};

export default meta;
