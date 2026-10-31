import type { Meta, StoryObj } from "@storybook/react-vite";

import { Body } from "./Body";

const meta: Meta<typeof Body> = {
  title: "Components/Body",
  component: Body,
};

type Story = StoryObj<typeof Body>;

export const Default: Story = {
  args: {
    children: "Body",
  },
};

export default meta;
