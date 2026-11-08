import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArrowUp, Mail, Megaphone, Star } from "pixelarticons/react";
import { useEffect, useState } from "react";

import { RxClaimView } from "../../client/RxClaimView";
import * as GetInvolved from "./GetInvolved";

const BTC_ADDRESS =
  "bc1qg59auj5wp08k9wtxax92w2rxwykeh4z8glxeqw4w5z3dzz47pyrqysreg3";
const CLAIM = {
  script: "0020" + "ab".repeat(32),
  proof: ["cd".repeat(32), "ef".repeat(32)],
  addr: BTC_ADDRESS,
  sig: "-----BEGIN PGP SIGNED MESSAGE-----\n\n2pm verified address claim\n-----BEGIN PGP SIGNATURE-----\n\n2pm\n-----END PGP SIGNATURE-----",
};

const TickingCounter = () => {
  const [value, setValue] = useState(1245132);

  useEffect(() => {
    const timer = setInterval(() => setValue((count) => count + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  return <GetInvolved.Counter value={value} />;
};

const FullGetInvolved = () => (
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
        <GetInvolved.Counter value={1245132} />
        <span>
          <GetInvolved.InlineIcon icon={ArrowUp} />
          people that think big tech sucks counter. share a link to{" "}
          <GetInvolved.Link href="https://2pm.io">
            https:
            <GetInvolved.UrlSlashes />
            2pm.io
          </GetInvolved.Link>
          <GetInvolved.CopyButton
            copied={false}
            labelKey="get-involved.make-noise.copy-link-label"
            onClick={() => {}}
          />{" "}
          to make the number go up
        </span>
      </GetInvolved.Body>
    </GetInvolved.Section>
    <GetInvolved.Section>
      <GetInvolved.Header>
        <GetInvolved.Heading>build</GetInvolved.Heading>
        <GetInvolved.Icon icon={Star} small />
      </GetInvolved.Header>
      <GetInvolved.Body>
        an <em>alpha</em> / <em>PoC</em> marketplace and media platform I built
        are on{" "}
        <GetInvolved.Link
          target="_blank"
          href="https://github.com/JakeElder/2pm"
        >
          Github
        </GetInvolved.Link>{" "}
        <GetInvolved.Muted>[for now]</GetInvolved.Muted>. It's early but if you
        think it's the right direction <em>star</em> / <em>follow</em> /{" "}
        <em>fork</em> away
      </GetInvolved.Body>
    </GetInvolved.Section>
    <GetInvolved.Donate
      btcAddress={BTC_ADDRESS}
      showClaim
      onToggleClaim={() => {}}
    />
    <RxClaimView claim={CLAIM} />
  </GetInvolved.Root>
);

const meta: Meta = {
  title: "Components/GetInvolved",
  render: () => <FullGetInvolved />,
};

type Story = StoryObj;

export const Default: Story = {};

export const CounterTicker: Story = {
  render: () => <TickingCounter />,
};

export default meta;
