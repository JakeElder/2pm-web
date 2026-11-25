import type { Meta, StoryObj } from "@storybook/react-vite";

import { messages } from "../../../lib/i18n/messages";
import { Hero, heroCopy } from "./Hero";

const meta: Meta<typeof Hero> = {
  title: "Components/Hero",
  component: Hero,
  args: {
    copy: heroCopy(messages.en),
  },
};

type Story = StoryObj<typeof Hero>;

export const Default: Story = {};

export default meta;
