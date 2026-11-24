import type { Meta, StoryObj } from "@storybook/react-vite";

import { Maintenance } from "./Maintenance";

const meta = {
  title: "Components/Maintenance",
  component: Maintenance,
  parameters: {
    layout: "fullscreen",
  },
} satisfies Meta<typeof Maintenance>;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export default meta;
