import type { Meta, StoryObj } from "@storybook/react-vite";

import { HeartCounter } from "../../client/HeartCounter";
import { LanguageSelector } from "../LanguageSelector";
import { Logo } from "../Logo";
import { Footer } from "./Footer";

const meta: Meta<typeof Footer> = {
  title: "Components/Footer",
  component: Footer,
};

type Story = StoryObj<typeof Footer>;

export const Default: Story = {
  args: {
    children: "Footer",
  },
};

export const WithLanguageSelector: Story = {
  render: () => (
    <Footer>
      <Logo
        style={{
          display: "block",
          width: "auto",
          height: "10px",
          color: "var(--subtext0)",
        }}
      />
      <HeartCounter total={128} hearted={false} />
      <LanguageSelector />
    </Footer>
  ),
};

export default meta;
