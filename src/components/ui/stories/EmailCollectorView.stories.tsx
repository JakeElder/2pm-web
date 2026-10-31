import type { Meta, StoryObj } from "@storybook/react-vite";

import { messages } from "../../../lib/i18n/messages";
import { EmailCollectorView } from "../../client/EmailCollectorView";

const noop = async () => {};

const meta: Meta<typeof EmailCollectorView> = {
  title: "Components/EmailCollector",
  component: EmailCollectorView,
  parameters: {
    layout: "padded",
  },
  args: {
    state: "idle",
    address: "",
    verificationState: "idle",
    copy: messages.en,
    onSubmit: noop,
    onVerify: noop,
    onRequestCode: noop,
  },
  argTypes: {
    state: {
      control: "select",
      options: ["idle", "submitted", "sending", "sent", "delivered", "failed"],
    },
    verificationState: {
      control: "select",
      options: ["idle", "checking", "incorrect", "valid", "locked"],
    },
    copy: {
      control: "select",
      options: ["en", "th"],
      mapping: messages,
    },
    onSubmit: { table: { disable: true } },
    onVerify: { table: { disable: true } },
    onRequestCode: { table: { disable: true } },
  },
};

type Story = StoryObj<typeof EmailCollectorView>;

export const Idle: Story = {};

export const Sending: Story = {
  args: {
    state: "sending",
    address: "name@example.com",
  },
};

export const Sent: Story = {
  args: {
    state: "sent",
    address: "name@example.com",
  },
};

export const Delivered: Story = {
  args: {
    state: "delivered",
    address: "name@example.com",
  },
};

export const Checking: Story = {
  args: {
    state: "sent",
    address: "name@example.com",
    verificationState: "checking",
  },
};

export const Incorrect: Story = {
  args: {
    state: "sent",
    address: "name@example.com",
    verificationState: "incorrect",
  },
};

export const Verified: Story = {
  args: {
    state: "delivered",
    address: "name@example.com",
    verificationState: "valid",
  },
};

export const Locked: Story = {
  args: {
    state: "delivered",
    address: "name@example.com",
    verificationState: "locked",
  },
};

export const Failed: Story = {
  args: {
    state: "failed",
    address: "name@example.com",
  },
};

export default meta;
