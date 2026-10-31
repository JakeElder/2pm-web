import type { Meta, StoryObj } from "@storybook/react-vite";

import { Layout } from "./Layout";

const meta: Meta<typeof Layout> = {
  title: "Components/Layout",
  component: Layout,
};

type Story = StoryObj<typeof Layout>;

export const Default: Story = {
  args: {
    children: "Body",
    footer: "Footer",
    header: "Header",
  },
};

export default meta;
