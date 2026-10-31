import type { Meta, StoryObj } from "@storybook/react-vite";

import { DesignLanguage } from "./DesignLanguage";

const meta: Meta<typeof DesignLanguage> = {
  title: "Components/DesignLanguage",
  component: DesignLanguage,
};

type Story = StoryObj<typeof DesignLanguage>;

export const Default: Story = {};

export default meta;
