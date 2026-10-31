import type { Meta, StoryObj } from "@storybook/react-vite";

import { PrivacyPolicy } from "./PrivacyPolicy";

const meta: Meta<typeof PrivacyPolicy> = {
  title: "Components/PrivacyPolicy",
  component: PrivacyPolicy,
};

type Story = StoryObj<typeof PrivacyPolicy>;

export const Default: Story = {};

export default meta;
