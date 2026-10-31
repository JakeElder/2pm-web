import type { Meta, StoryObj } from "@storybook/react-vite";

import { SvgLogo } from "./SvgLogo";

const meta: Meta<typeof SvgLogo> = {
  title: "Components/SvgLogo",
  component: SvgLogo,
};

type Story = StoryObj<typeof SvgLogo>;

export const Default: Story = {};

export const Small: Story = {
  args: {
    small: true,
  },
};

export default meta;
