import type { Meta, StoryObj } from "@storybook/react-vite";

import { messages } from "../../../lib/i18n/messages";
import { PrivacyPolicy } from "./PrivacyPolicy";

const meta: Meta<typeof PrivacyPolicy> = {
  title: "Components/PrivacyPolicy",
  component: PrivacyPolicy,
  args: {
    copy: messages.en.privacy,
  },
  argTypes: {
    copy: {
      control: "select",
      options: ["en", "th"],
      mapping: {
        en: messages.en.privacy,
        th: messages.th.privacy,
      },
    },
  },
};

type Story = StoryObj<typeof PrivacyPolicy>;

export const Default: Story = {};

export default meta;
