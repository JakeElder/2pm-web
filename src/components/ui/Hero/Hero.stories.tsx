import type { Meta, StoryObj } from "@storybook/react-vite";

import { Hero } from "./Hero";

const meta: Meta<typeof Hero> = {
  title: "Components/Hero",
  component: Hero,
};

type Story = StoryObj<typeof Hero>;

export const Default: Story = {};

export default meta;
