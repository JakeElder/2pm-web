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
import { useTranslation } from "react-i18next";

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
  const { t } = useTranslation();
  const [urlCopied, setUrlCopied] = useState(false);
  const counter = useCounter(initialCounter);
  const copyTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  useEffect(() => () => clearTimeout(copyTimeout.current), []);

  useEffect(() => {
    document.title = t("get-involved.title.counter-current", {
      counter: formatCounter(counter),
    });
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
          <GetInvolvedView.Heading>
            {t("get-involved.get-in-touch.title")}
          </GetInvolvedView.Heading>
          <GetInvolvedView.Icon icon={Mail} />
        </GetInvolvedView.Header>
        <GetInvolvedView.Body>
          {t("get-involved.get-in-touch.p1")}
          <GetInvolvedView.Separator />
          <GetInvolvedView.Link href="mailto:jake@2pm.io">
            {t("get-involved.get-in-touch.link-text")}
          </GetInvolvedView.Link>
          <GetInvolvedView.Separator />
          {t("get-involved.get-in-touch.p2-tyrants-lead")}{" "}
          <a
            href="https://apnews.com/article/trump-inauguration-tech-billionaires-zuckerberg-musk-wealth-0896bfc3f50d941d62cebc3074267ecd"
            target="_blank"
          >
            {t("get-involved.get-in-touch.p2-tyrants-link")}
          </a>{" "}
          {t("get-involved.get-in-touch.p2-bunkers-lead")}{" "}
          <a
            href="https://www.bbc.com/news/articles/cly17834524o"
            target="_blank"
          >
            {t("get-involved.get-in-touch.p2-bunkers-link")}
          </a>{" "}
          {t("get-involved.get-in-touch.p2-gets")}
          <em>{t("get-involved.get-in-touch.p2-emphasis")}</em>
          {t("get-involved.get-in-touch.p2-suffix")}
        </GetInvolvedView.Body>
      </GetInvolvedView.Section>
      <GetInvolvedView.Section>
        <GetInvolvedView.Header>
          <GetInvolvedView.Heading>
            {t("get-involved.make-noise.title")}
          </GetInvolvedView.Heading>
          <GetInvolvedView.Icon icon={Megaphone} />
        </GetInvolvedView.Header>
        <GetInvolvedView.Body>
          <GetInvolvedView.Counter value={counter} />
          <span>
            {t("get-involved.make-noise.p1-intro")}
            <em>{t("get-involved.make-noise.p1-quote-current")}</em>{" "}
            {t("get-involved.make-noise.p1-counter")}
            <em>&trade;</em>
            <GetInvolvedView.Separator />
            {t("get-involved.make-noise.p1-share")}{" "}
            <GetInvolvedView.Link href={SITE_URL}>
              https:
              <GetInvolvedView.UrlSlashes />
              2pm.io
            </GetInvolvedView.Link>
            <GetInvolvedView.CopyButton
              copied={urlCopied}
              labelKey="get-involved.make-noise.copy-link-label"
              onClick={() => void copySiteUrl()}
            />{" "}
            {t("get-involved.make-noise.p1-suffix")}
          </span>
        </GetInvolvedView.Body>
      </GetInvolvedView.Section>
      <GetInvolvedView.Section>
        <GetInvolvedView.Header>
          <GetInvolvedView.Heading>
            {t("get-involved.build.title")}
          </GetInvolvedView.Heading>
          <GetInvolvedView.Icon icon={Star} small />
        </GetInvolvedView.Header>
        <GetInvolvedView.Body>
          {t("get-involved.build.p1-prefix")}
          <em>{t("get-involved.build.p1-alpha")}</em> /{" "}
          <em>{t("get-involved.build.p1-poc-current")}</em>
          {t("get-involved.build.p1-platforms-current")}
          <GetInvolvedView.Link
            target="_blank"
            href="https://github.com/JakeElder/2pm"
          >
            {t("get-involved.build.link-text-current")}
          </GetInvolvedView.Link>{" "}
          {t("get-involved.build.p2-lead")}
          <em>{t("get-involved.build.p2-star")}</em> /{" "}
          <em>{t("get-involved.build.p2-follow")}</em> /{" "}
          <em>{t("get-involved.build.p2-fork")}</em>
          {t("get-involved.build.p2-tail-current")}
        </GetInvolvedView.Body>
      </GetInvolvedView.Section>
      <RxClaim capApiEndpoint={capApiEndpoint} />
    </GetInvolvedView.Root>
  );
};
