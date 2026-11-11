"use client";

import copyTextToClipboard from "copy-text-to-clipboard";
import {
  ArrowUp,
  ArrowUpBox,
  Mail,
  Megaphone,
  Star,
} from "pixelarticons/react";
import { useEffect, useRef, useState } from "react";

import { useCounter } from "../../lib/use-counter";
import { GetInvolved as GetInvolvedView } from "../ui/GetInvolved";
import { formatCounter } from "../ui/GetInvolved/GetInvolvedSection";
import { RxClaim } from "./RxClaim";

const SITE_URL = "https://2pm.io";

export const GetInvolved = ({
  capApiEndpoint,
  initialCounter,
}: {
  capApiEndpoint?: string;
  initialCounter: number;
}) => {
  const [urlCopied, setUrlCopied] = useState(false);
  const counter = useCounter(initialCounter);
  const copyTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  useEffect(() => () => clearTimeout(copyTimeout.current), []);

  useEffect(() => {
    document.title = `2pm | ${formatCounter(counter)} people think big tech sucks`;
  }, [counter]);

  const copySiteUrl = () => {
    const copied = copyTextToClipboard(SITE_URL);
    setUrlCopied(copied);
    if (copied) {
      clearTimeout(copyTimeout.current);
      copyTimeout.current = setTimeout(() => setUrlCopied(false), 2000);
    }
  };

  return (
    <GetInvolvedView.Root>
      <GetInvolvedView.Section>
        <GetInvolvedView.Header>
          <GetInvolvedView.Heading>get in touch</GetInvolvedView.Heading>
          <GetInvolvedView.Icon icon={Mail} />
        </GetInvolvedView.Header>
        <GetInvolvedView.Body>
          email me
          <GetInvolvedView.Separator />
          <GetInvolvedView.Link href="mailto:jake@2pm.io">
            jake@2pm.io
          </GetInvolvedView.Link>
          <GetInvolvedView.Separator />
          whoever sends the best picture of donald trump and mark zuckerberg
          throwing toys out of their prams get an <em>@2pm.io</em> email address
        </GetInvolvedView.Body>
      </GetInvolvedView.Section>
      <GetInvolvedView.Section>
        <GetInvolvedView.Header>
          <GetInvolvedView.Heading>make some noise</GetInvolvedView.Heading>
          <GetInvolvedView.Icon icon={Megaphone} />
        </GetInvolvedView.Header>
        <GetInvolvedView.Body>
          <GetInvolvedView.Counter value={counter} />
          <span>
            this is the <em>people that think big tech sucks</em> counter
            <em>&trade;</em>
            <GetInvolvedView.Separator />
            share a link to{" "}
            <GetInvolvedView.Link href={SITE_URL}>
              https:
              <GetInvolvedView.UrlSlashes />
              2pm.io
            </GetInvolvedView.Link>
            <GetInvolvedView.CopyButton
              copied={urlCopied}
              label="Copy https://2pm.io"
              onClick={() => void copySiteUrl()}
            />{" "}
            to make the number go up
          </span>
        </GetInvolvedView.Body>
      </GetInvolvedView.Section>
      <GetInvolvedView.Section>
        <GetInvolvedView.Header>
          <GetInvolvedView.Heading>build</GetInvolvedView.Heading>
          <GetInvolvedView.Icon icon={Star} small />
        </GetInvolvedView.Header>
        <GetInvolvedView.Body>
          an <em>alpha</em> / <em>proof of concept</em> marketplace and media
          platform I built are on{" "}
          <GetInvolvedView.Link
            target="_blank"
            href="https://github.com/JakeElder/2pm"
          >
            Github
          </GetInvolvedView.Link>{" "}
          for now. It's early but <em>star</em> / <em>follow</em> /{" "}
          <em>fork</em> away. we'll figure it out probably
        </GetInvolvedView.Body>
      </GetInvolvedView.Section>
      <RxClaim capApiEndpoint={capApiEndpoint} />
    </GetInvolvedView.Root>
  );
};
