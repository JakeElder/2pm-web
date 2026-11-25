import type { Meta, StoryObj } from "@storybook/react-vite";

import { languageOptions } from "../../../lib/i18n/locale-options";
import { LanguageSelector } from "./LanguageSelector";

const meta: Meta<typeof LanguageSelector> = {
  title: "Components/LanguageSelector",
  component: LanguageSelector,
  args: {
    locale: "en",
    options: languageOptions,
  },
};

type Story = StoryObj<typeof LanguageSelector>;

export const Default: Story = {
  render: (args) => (
    <div style={{ padding: 40 }}>
      <LanguageSelector {...args} />
    </div>
  ),
};

export const Open: Story = {
  args: {
    initialOpen: true,
  },
  render: (args) => (
    <>
      <div style={{ padding: 48 }}>
        <h1>2pm</h1>
        <p>Background content remains visible through the glass.</p>
      </div>
      <LanguageSelector {...args} />
    </>
  ),
};

export default meta;
