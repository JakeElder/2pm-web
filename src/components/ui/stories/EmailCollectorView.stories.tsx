import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ComponentProps, useState } from "react";

import { messages } from "../../../lib/i18n/messages";
import { EmailCollectorView } from "../../client/EmailCollectorView";
import { EmailCollectorLoading } from "../../server/EmailCollectorLoading";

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

const debugStates = [
  { id: "loading", label: "loading" },
  { id: "unregistered", label: "loaded (not registered)" },
  { id: "registered", label: "loaded (registered)" },
] as const;
type DebugState = (typeof debugStates)[number]["id"];

const EmailCollectorLoadingStory = (
  props: ComponentProps<typeof EmailCollectorView>,
) => {
  const [debugState, setDebugState] = useState<DebugState>("loading");
  const registered = debugState === "registered";

  return (
    <div>
      <div
        style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}
      >
        {debugStates.map(({ id, label }) => (
          <button
            type="button"
            aria-pressed={debugState === id}
            onClick={() => setDebugState(id)}
            key={id}
          >
            {label}
          </button>
        ))}
      </div>
      {debugState === "loading" ? (
        <EmailCollectorLoading copy={props.copy} />
      ) : (
        <EmailCollectorView
          {...props}
          state={registered ? "delivered" : "idle"}
          address={registered ? "name@example.com" : ""}
          emailField={emailField(registered ? "name@example.com" : "")}
          verificationState={registered ? "valid" : "idle"}
        />
      )}
    </div>
  );
};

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
    copy: messages.en,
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
    resendInSeconds: {
      control: { type: "number", min: 0, max: 60, step: 1 },
    },
    copy: {
      control: "select",
      options: ["en", "th"],
      mapping: messages,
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

export const Loading: Story = {
  render: (args) => <EmailCollectorLoadingStory {...args} />,
};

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
    resendInSeconds: 60,
  },
};

export const Delivered: Story = {
  args: {
    state: "delivered",
    address: "name@example.com",
    emailField: emailField("name@example.com"),
    resendInSeconds: 45,
  },
};

export const ResendReady: Story = {
  args: {
    state: "delivered",
    address: "name@example.com",
    emailField: emailField("name@example.com"),
    resendInSeconds: 0,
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
    resendInSeconds: 20,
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
    resendInSeconds: 0,
  },
};

export const InvalidEmail: Story = {
  args: {
    address: "not-an-email",
    emailField: emailField("not-an-email"),
    emailError: messages.en.invalidEmail,
  },
};

export const SubmissionFailed: Story = {
  args: {
    state: "failed",
    address: "name@example.com",
    emailField: emailField("name@example.com"),
    emailError: messages.en.sendFailed,
  },
};

export const Failed: Story = {
  args: {
    state: "failed",
    address: "name@example.com",
    emailField: emailField("name@example.com"),
    emailError: messages.en.deliveryFailed,
  },
};

export const InvalidCode: Story = {
  args: {
    state: "sent",
    address: "name@example.com",
    emailField: emailField("name@example.com"),
    codeField: codeField("123"),
    verificationError: messages.en.invalidCode,
  },
};

export const VerificationFailed: Story = {
  args: {
    state: "sent",
    address: "name@example.com",
    emailField: emailField("name@example.com"),
    codeField: codeField("123456"),
    verificationError: messages.en.verificationFailed,
  },
};

export default meta;
