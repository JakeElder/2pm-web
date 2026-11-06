import type { Meta, StoryObj } from "@storybook/react-vite";

import { EmailCollectorView } from "../../client/EmailCollectorView";

const noop = () => {};
const noopAsync = async () => {};
const field = (name: string, value = "") => ({
  name,
  value,
  onChange: noop,
  onBlur: noop,
  ref: noop,
});
const emailField = (value = "") => field("email", value);
const codeField = (value = "") => field("code", value);

const meta: Meta<typeof EmailCollectorView> = {
  title: "Components/EmailCollector",
  component: EmailCollectorView,
  parameters: {
    layout: "padded",
  },
  args: {
    state: "idle",
    address: "",
    emailField: emailField(),
    codeField: codeField(),
    verificationState: "idle",
    onSubmit: noop,
    onVerify: noop,
    onRequestCode: noopAsync,
    onEmailErrorClose: noop,
    onVerificationErrorClose: noop,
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
    emailField: { table: { disable: true } },
    codeField: { table: { disable: true } },
    onSubmit: { table: { disable: true } },
    onVerify: { table: { disable: true } },
    onRequestCode: { table: { disable: true } },
    onEmailErrorClose: { table: { disable: true } },
    onVerificationErrorClose: { table: { disable: true } },
  },
};

type Story = StoryObj<typeof EmailCollectorView>;

export const Idle: Story = {};

export const Sending: Story = {
  args: {
    state: "sending",
    address: "name@example.com",
    emailField: emailField("name@example.com"),
  },
};

export const Sent: Story = {
  args: {
    state: "sent",
    address: "name@example.com",
    emailField: emailField("name@example.com"),
  },
};

export const Delivered: Story = {
  args: {
    state: "delivered",
    address: "name@example.com",
    emailField: emailField("name@example.com"),
  },
};

export const Checking: Story = {
  args: {
    state: "sent",
    address: "name@example.com",
    emailField: emailField("name@example.com"),
    codeField: codeField("123456"),
    verificationState: "checking",
  },
};

export const Incorrect: Story = {
  args: {
    state: "sent",
    address: "name@example.com",
    emailField: emailField("name@example.com"),
    codeField: codeField("123456"),
    verificationState: "incorrect",
  },
};

export const Verified: Story = {
  args: {
    state: "delivered",
    address: "name@example.com",
    emailField: emailField("name@example.com"),
    codeField: codeField("123456"),
    verificationState: "valid",
  },
};

export const Locked: Story = {
  args: {
    state: "delivered",
    address: "name@example.com",
    emailField: emailField("name@example.com"),
    codeField: codeField("123456"),
    verificationState: "locked",
  },
};

export const InvalidEmail: Story = {
  args: {
    address: "not-an-email",
    emailField: emailField("not-an-email"),
    emailInvalid: true,
  },
};

export const SubmissionFailed: Story = {
  args: {
    state: "failed",
    address: "name@example.com",
    emailField: emailField("name@example.com"),
    emailServer: { type: "429" },
  },
};

export const Failed: Story = {
  args: {
    state: "failed",
    address: "name@example.com",
    emailField: emailField("name@example.com"),
    emailServer: { type: "delivery" },
  },
};

export const InvalidCode: Story = {
  args: {
    state: "sent",
    address: "name@example.com",
    emailField: emailField("name@example.com"),
    codeField: codeField("123"),
    codeInvalid: true,
  },
};

export const VerificationFailed: Story = {
  args: {
    state: "sent",
    address: "name@example.com",
    emailField: emailField("name@example.com"),
    codeField: codeField("123456"),
    codeServer: { type: "network" },
  },
};

export default meta;
