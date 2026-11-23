import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ComponentProps, useEffect, useState } from "react";

import { EmailInput } from "./EmailInput";

const field = {
  name: "email",
  value: "name@example.com",
  onChange: () => {},
  onBlur: () => {},
  ref: () => {},
};

const InteractiveEmailInput = (props: ComponentProps<typeof EmailInput>) => {
  const [value, setValue] = useState(props.field.value);
  useEffect(() => setValue(props.field.value), [props.field.value]);

  return (
    <EmailInput
      {...props}
      field={{
        ...props.field,
        value,
        onChange: (next) =>
          setValue(typeof next === "string" ? next : next.target.value),
      }}
    />
  );
};

const meta = {
  title: "Components/EmailInput",
  component: EmailInput,
  render: (args) => <InteractiveEmailInput {...args} />,
  args: {
    field,
    disabled: false,
    loading: false,
  },
} satisfies Meta<typeof EmailInput>;

type Story = StoryObj<typeof EmailInput>;

export const Default: Story = {};

export const Invalid: Story = {
  args: {
    errorKey: "email-form.error.invalid-email",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};

export const Loading: Story = {
  args: {
    loading: true,
  },
};

export default meta;
