import type { Meta, StoryObj } from "@storybook/react-vite";

import { LanguageSelector } from "../LanguageSelector";
import { SvgLogo } from "../SvgLogo";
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
      <SvgLogo small />
      <LanguageSelector />
    </Footer>
  ),
};

export default meta;
