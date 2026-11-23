import type { Meta, StoryObj } from "@storybook/react-vite";

import { VerificationInput } from "./VerificationInput";

const field = {
  name: "code",
  value: "",
  onChange: () => {},
  onBlur: () => {},
  ref: () => {},
};

const meta = {
  title: "Components/VerificationInput",
  component: VerificationInput,
  args: {
    address: "name@example.com",
    field,
    disabled: false,
    masked: false,
    onSubmit: () => {},
  },
} satisfies Meta<typeof VerificationInput>;

type Story = StoryObj<typeof VerificationInput>;

export const Default: Story = {};

export const Invalid: Story = {
  args: {
    errorKey: "verification-form.error.invalid-code",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};

export const Masked: Story = {
  args: {
    masked: true,
  },
};

export default meta;
