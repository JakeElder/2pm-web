import type { Meta, StoryObj } from "@storybook/react-vite";

import { RxClaimView } from "../../client/RxClaimView";

const meta: Meta<typeof RxClaimView> = {
  title: "Components/RxClaim",
  component: RxClaimView,
  args: {
    claim: {
      address: "bc1qexampleaddress",
      verified: true,
      proof: [
        "387dda972479eed71c169b416d72f3a31512ea8a3e6ef91ec8ff0d85bb1d3660",
        "05ddc623dd1d670fe628b3656fd12aa58a79c6bdba80ff6e192d056548586282",
        "0553682a2bce4e97966e6fc0eb56ca3cad94c5ec4eaa327e274e7f6cb1023146",
      ],
      amount: 21000,
    },
  },
  argTypes: {
    claim: { control: "object" },
  },
};

type Story = StoryObj<typeof RxClaimView>;

export const Claim: Story = {};

export const Loading: Story = {
  args: {
    claim: undefined,
  },
};

export const Error: Story = {
  args: {
    claim: { error: "claim failed" },
  },
};

export default meta;
