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

// Crosses 999,999 -> 1,000,000 within seconds: repeated one-row 9 -> 0
// wheel rollovers, new digit-box and comma mounts. The 300ms cadence
// outpaces the 450ms scroll, so retargets also land mid-flight.
const RolloverCounter = () => {
  const [value, setValue] = useState(999_993);

  useEffect(() => {
    const timer = setInterval(() => setValue((count) => count + 7), 300);
    return () => clearInterval(timer);
  }, []);

  return <GetInvolved.Counter value={value} />;
};

// Click-driven transition controls: each button performs one reviewed
// transition on demand. Story-only state; the production Counter is
// unchanged.
const ControlledCounter = () => {
  const [value, setValue] = useState(1_245_132);

  const rollover = () => {
    setValue((count) => Math.floor(count / 10) * 10 + 9);
    setTimeout(() => setValue((count) => count + 1), 600);
  };
  const mountBoundary = () => {
    setValue(999_999);
    setTimeout(() => setValue(1_000_000), 800);
  };
  const rapidUpdates = () => {
    for (let i = 1; i <= 6; i++) {
      setTimeout(() => setValue((count) => count + 1), i * 120);
    }
  };
  // One setState per click: a single large value jump, not many increments.
  const jump = (amount: number) => () => setValue((count) => count + amount);

  return (
    <div>
      <GetInvolved.Counter value={value} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 16 }}>
        <button type="button" onClick={() => setValue((count) => count + 1)}>
          increment +1
        </button>
        <button type="button" onClick={jump(1_000)}>
          +1,000
        </button>
        <button type="button" onClick={jump(10_000)}>
          +10,000
        </button>
        <button type="button" onClick={jump(1_000_000)}>
          +1,000,000
        </button>
        <button type="button" onClick={jump(10_000_000)}>
          +10,000,000
        </button>
        <button type="button" onClick={rollover}>
          9 -&gt; 0 rollover
        </button>
        <button type="button" onClick={mountBoundary}>
          999,999 -&gt; 1,000,000
        </button>
        <button type="button" onClick={rapidUpdates}>
          rapid updates
        </button>
        <button type="button" onClick={() => setValue(0)}>
          Reset to 0
        </button>
      </div>
    </div>
  );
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
            label="Copy https://2pm.io"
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
      requesting={false}
      showQr={false}
      showClaim
      onRequest={() => {}}
      onToggleQr={() => {}}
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

export const CounterRollover: Story = {
  render: () => <RolloverCounter />,
};

export const CounterControls: Story = {
  render: () => <ControlledCounter />,
};

export default meta;
