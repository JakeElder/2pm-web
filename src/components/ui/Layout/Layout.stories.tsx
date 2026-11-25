import type { Meta, StoryObj } from "@storybook/react-vite";

import { languageOptions } from "../../../lib/i18n/locale-options";
import { Body } from "../Body";
import { Footer } from "../Footer";
import { Header } from "../Header";
import { LanguageSelector } from "../LanguageSelector";
import { Layout } from "./Layout";

const meta: Meta<typeof Layout> = {
  title: "Components/Layout",
  component: Layout,
};

type Story = StoryObj<typeof Layout>;

export const Default: Story = {
  render: () => (
    <Layout>
      <Header>Header</Header>
      <Body>Body</Body>
      <Footer>Footer</Footer>
    </Layout>
  ),
};

export const WithLanguageSelector: Story = {
  render: () => (
    <Layout>
      <Header>Header</Header>
      <Body>Body</Body>
      <Footer>
        <span>2pm</span>
        <LanguageSelector locale="en" options={languageOptions} />
      </Footer>
    </Layout>
  ),
};

export default meta;
