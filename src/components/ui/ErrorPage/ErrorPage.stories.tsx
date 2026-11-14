import type { Meta, StoryObj } from "@storybook/react-vite";
import { Frown } from "pixelarticons/react";

import { Logo } from "../Logo";
import * as ErrorPage from "./ErrorPage";

const meta: Meta = {
  title: "Components/ErrorPage",
  render: () => (
    <ErrorPage.Root>
      <ErrorPage.Logo>
        <Logo />
      </ErrorPage.Logo>
      <ErrorPage.Body>
        <ErrorPage.Heading>
          server overloaded <Frown aria-hidden="true" />
        </ErrorPage.Heading>
        <ErrorPage.SubHeading>try again soon</ErrorPage.SubHeading>
      </ErrorPage.Body>
    </ErrorPage.Root>
  ),
};

type Story = StoryObj;

export const ServerOverloaded: Story = {};

export default meta;
