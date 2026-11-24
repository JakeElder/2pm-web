import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentProps } from "react";

import { languageOptions } from "../../../lib/i18n/locale-options";
import { Body } from "../Body";
import * as EmailCollector from "../EmailCollector";
import { Footer } from "../Footer";
import { Header } from "../Header";
import { Hero } from "../Hero";
import { LanguageSelector } from "../LanguageSelector";
import { Layout } from "../Layout";
import { Logo } from "../Logo";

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

const DefaultLayout = (
  props: ComponentProps<typeof EmailCollector.Content>,
) => (
  <Layout>
    <Header>
      <Logo style={{ display: "block", width: "auto", height: "16px" }} />
    </Header>
    <Body>
      <Hero />
      <EmailCollector.Root>
        <EmailCollector.Heading
          loading={props.loading}
          registered={props.verificationState === "valid"}
        />
        <EmailCollector.Content {...props} />
      </EmailCollector.Root>
    </Body>
    <Footer>
      <Logo style={{ display: "block", width: "auto", height: "10px" }} />
      <LanguageSelector locale="en" options={languageOptions} />
    </Footer>
  </Layout>
);

const meta: Meta<typeof EmailCollector.Content> = {
  title: "Layouts/DefaultLayout",
  component: EmailCollector.Content,
  parameters: {
    layout: "fullscreen",
  },
  render: (args) => <DefaultLayout {...args} />,
  args: {
    state: "idle",
    address: "",
    emailField: emailField(),
    codeField: codeField(),
    verificationState: "idle",
    resendInSeconds: 60,
    resending: false,
    loading: false,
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

export const Loading: Story = {
  args: {
    loading: true,
  },
};

export const Idle: Story = {};

export const Error: Story = {
  args: {
    state: "failed",
    address: "name@example.com",
    emailField: emailField("name@example.com"),
    emailServer: { type: "delivery" },
  },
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

export const Success: Story = {
  args: {
    state: "delivered",
    address: "name@example.com",
    emailField: emailField("name@example.com"),
    codeField: codeField("123456"),
    verificationState: "valid",
  },
};

export default meta;
