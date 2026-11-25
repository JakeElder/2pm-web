import type { Meta, StoryObj } from "@storybook/react-vite";

import { CollectorStatus } from "./CollectorStatus";

const meta = {
  title: "Components/CollectorStatus",
  component: CollectorStatus,
  args: {
    status: "sent",
  },
  argTypes: {
    status: {
      control: "select",
      options: [
        "idle",
        "loading",
        "sending",
        "resending",
        "sent",
        "delivered",
        "checking",
        "incorrect",
        "locked",
        "verified",
        "failed",
      ],
    },
  },
} satisfies Meta<typeof CollectorStatus>;

type Story = StoryObj<typeof CollectorStatus>;

export const Default: Story = {};

export const Idle: Story = {
  args: { status: "idle" },
};

export const Loading: Story = {
  args: { status: "loading" },
};

export const Sending: Story = {
  args: { status: "sending" },
};

export const Resending: Story = {
  args: { status: "resending" },
};

export const Delivered: Story = {
  args: { status: "delivered" },
};

export const Checking: Story = {
  args: { status: "checking" },
};

export const Incorrect: Story = {
  args: { status: "incorrect" },
};

export const Locked: Story = {
  args: { status: "locked" },
};

export const Verified: Story = {
  args: { status: "verified" },
};

export default meta;
