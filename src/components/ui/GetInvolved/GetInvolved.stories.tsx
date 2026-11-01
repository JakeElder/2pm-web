import type { Meta, StoryObj } from "@storybook/react-vite";

import { GetInvolved } from "./GetInvolved";

const meta: Meta<typeof GetInvolved> = {
  title: "Components/GetInvolved",
  component: GetInvolved,
};

type Story = StoryObj<typeof GetInvolved>;

export const Default: Story = {};

export default meta;
