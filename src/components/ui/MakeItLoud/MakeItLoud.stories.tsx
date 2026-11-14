import type { Meta, StoryObj } from "@storybook/react-vite";

import { playbackErrorKey } from "../../../lib/playback-error";
import { DotCanvas } from "../../client/DotCanvas";
import { StreamChannelProvider } from "../../client/StreamChannel";
import { MakeItLoud } from "./MakeItLoud";

const InContextScene = () => (
  <div style={{ position: "relative", minHeight: "100vh" }}>
    <DotCanvas />
    <div style={{ height: 160 }} />
    <MakeItLoud />
    <footer
      style={{
        boxSizing: "border-box",
        display: "flex",
        alignItems: "center",
        maxWidth: 1180,
        margin: "0 auto",
        padding: "24px 40px",
        minHeight: 64,
      }}
    >
      footer
    </footer>
  </div>
);

const meta: Meta<typeof MakeItLoud> = {
  title: "Components/MakeItLoud",
  component: MakeItLoud,
  decorators: [
    (Story) => (
      <StreamChannelProvider baseUrl="/api/stream/">
        <Story />
      </StreamChannelProvider>
    ),
  ],
};

type Story = StoryObj<typeof MakeItLoud>;

export const Default: Story = {};

export const PlaybackError: Story = {
  args: {
    initialPlaybackError: playbackErrorKey(),
  },
};

export const InContext: Story = {
  render: () => <InContextScene />,
};

export default meta;
