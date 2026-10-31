import type { Meta, StoryObj } from "@storybook/react-vite";

import { DotGrid } from "../../client/DotEq";

const levels = Array.from(
  { length: 24 },
  (_, index) => 0.15 + ((index * 7) % 10) / 12,
);

const meta: Meta<typeof DotGrid> = {
  title: "Components/DotEq",
  component: DotGrid,
  args: {
    levels,
    columns: 24,
    rows: 15,
    dotSize: 3,
    gap: 1,
  },
  argTypes: {
    rows: { control: { type: "number", min: 1, max: 41, step: 2 } },
    columns: { control: { type: "number", min: 1, max: 48, step: 1 } },
    dotSize: { control: { type: "number", min: 1, max: 10, step: 1 } },
    gap: { control: { type: "number", min: 0, max: 8, step: 1 } },
  },
};

type Story = StoryObj<typeof DotGrid>;

export const Active: Story = {};

export const Rest: Story = {
  args: {
    levels: [],
  },
};

export default meta;
