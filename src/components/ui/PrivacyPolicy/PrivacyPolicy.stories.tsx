import type { Meta, StoryObj } from "@storybook/react-vite";

import { messages } from "../../../lib/i18n/messages";
import { PrivacyPolicy, privacyPolicyCopy } from "./PrivacyPolicy";

const meta: Meta<typeof PrivacyPolicy> = {
  title: "Components/PrivacyPolicy",
  component: PrivacyPolicy,
  args: {
    copy: privacyPolicyCopy(messages.en),
  },
};

type Story = StoryObj<typeof PrivacyPolicy>;

export const Default: Story = {};

export default meta;
