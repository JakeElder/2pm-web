import type { Meta, StoryObj } from "@storybook/react-vite";

import { VerificationResend } from "./VerificationResend";

const meta = {
  title: "Components/VerificationResend",
  component: VerificationResend,
  args: {
    showSeparator: true,
    resendInSeconds: 60,
    resending: false,
    onRequestCode: async () => {},
  },
  argTypes: {
    resendInSeconds: {
      control: { type: "number", min: 0, max: 60, step: 1 },
    },
  },
} satisfies Meta<typeof VerificationResend>;

type Story = StoryObj<typeof VerificationResend>;

export const Default: Story = {};

export const Ready: Story = {
  args: {
    resendInSeconds: 0,
  },
};

export const Resending: Story = {
  args: {
    resendInSeconds: 0,
    resending: true,
  },
};

export default meta;
