import type { Meta, StoryObj } from "@storybook/react-vite";

import { messages } from "../../../lib/i18n/messages";
import { Hero } from "./Hero";

const meta: Meta<typeof Hero> = {
  title: "Components/Hero",
  component: Hero,
  args: {
    copy: messages.en.hero,
  },
  argTypes: {
    copy: {
      control: "select",
      options: ["en", "th"],
      mapping: {
        en: messages.en.hero,
        th: messages.th.hero,
      },
    },
  },
};

type Story = StoryObj<typeof Hero>;

export const Default: Story = {};

export default meta;
