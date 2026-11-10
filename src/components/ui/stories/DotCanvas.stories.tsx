import type { Meta, StoryObj } from "@storybook/react-vite";

import { DotCanvas } from "../../client/DotCanvas";

const meta: Meta<typeof DotCanvas> = {
  title: "Components/DotCanvas",
  component: DotCanvas,
};

type Story = StoryObj<typeof DotCanvas>;

export const Default: Story = {
  render: () => (
    <>
      <DotCanvas />
      <main style={{ position: "relative", zIndex: 1, padding: 48 }}>
        <h1>2pm</h1>
        <p>A subtle dot grid behind the page.</p>
      </main>
    </>
  ),
};

export default meta;
