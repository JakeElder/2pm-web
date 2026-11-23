import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ComponentProps, useState } from "react";

import * as EmailCollector from "./index";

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

const EmailCollectorStory = (
  props: ComponentProps<typeof EmailCollector.Content>,
) => (
  <EmailCollector.Root>
    <EmailCollector.Heading registered={props.verificationState === "valid"} />
    <EmailCollector.Content {...props} />
  </EmailCollector.Root>
);

const EmailCollectorLoadingStory = (
  props: ComponentProps<typeof EmailCollector.Content>,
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
        <EmailCollector.Loading />
      ) : (
        <EmailCollectorStory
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

const meta: Meta<typeof EmailCollector.Content> = {
  title: "Components/EmailCollector",
  component: EmailCollector.Content,
  parameters: {
    layout: "padded",
  },
  render: (args) => <EmailCollectorStory {...args} />,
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
    resendInSeconds: {
      control: { type: "number", min: 0, max: 60, step: 1 },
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

type Story = StoryObj<typeof EmailCollector.Content>;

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

export const Resending: Story = {
  args: {
    state: "delivered",
    address: "name@example.com",
    emailField: emailField("name@example.com"),
    resendInSeconds: 0,
    resending: true,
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
