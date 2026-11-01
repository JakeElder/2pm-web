import type { Meta, StoryObj } from "@storybook/react-vite";
import { Mail, Megaphone, Star } from "pixelarticons/react";

import * as GetInvolved from "./GetInvolved";

const meta: Meta<typeof GetInvolved.Donate> = {
  title: "Components/GetInvolved",
  component: GetInvolved.Donate,
  args: {
    showClaim: false,
    onToggleClaim: () => {},
  },
};

type Story = StoryObj<typeof GetInvolved.Donate>;

const render: Story["render"] = (args) => (
  <GetInvolved.Root>
    <GetInvolved.Section>
      <GetInvolved.Header>
        <GetInvolved.Heading>get in touch</GetInvolved.Heading>
        <GetInvolved.Icon icon={Mail} />
      </GetInvolved.Header>
      <GetInvolved.Body>
        email me
        <GetInvolved.Separator />
        <GetInvolved.Link href="mailto:jake@2pm.io">
          jake@2pm.io
        </GetInvolved.Link>
      </GetInvolved.Body>
    </GetInvolved.Section>
    <GetInvolved.Section>
      <GetInvolved.Header>
        <GetInvolved.Heading>make some noise</GetInvolved.Heading>
        <GetInvolved.Icon icon={Megaphone} />
      </GetInvolved.Header>
      <GetInvolved.Body>
        <GetInvolved.Counter />
      </GetInvolved.Body>
    </GetInvolved.Section>
    <GetInvolved.Section>
      <GetInvolved.Header>
        <GetInvolved.Heading>build</GetInvolved.Heading>
        <GetInvolved.Icon icon={Star} small />
      </GetInvolved.Header>
      <GetInvolved.Body>
        Some <em>alpha</em> / <em>PoC</em> marketplaces and media platforms I
        built are on{" "}
        <GetInvolved.Link
          target="_blank"
          href="https://github.com/JakeElder/2pm"
        >
          Github
        </GetInvolved.Link>{" "}
        <GetInvolved.Muted>[for now]</GetInvolved.Muted>. It's early but if you
        think it's the right direction put a
        star on it
      </GetInvolved.Body>
    </GetInvolved.Section>
    <GetInvolved.Donate {...args} />
  </GetInvolved.Root>
);

export const Default: Story = { render };

export const WithBtcAddress: Story = {
  render,
  args: {
    btcAddress:
      "bc1qg59auj5wp08k9wtxax92w2rxwykeh4z8glxeqw4w5z3dzz47pyrqysreg3",
  },
};

export default meta;
