"use client";

import {
  Blocks,
  Copy,
  Heart,
  Mail,
  Megaphone,
  Money,
} from "pixelarticons/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import css from "./GetInvolved.module.css";

const sections = [
  {
    titleKey: "get-involved.get-in-touch.title",
    Icon: Mail,
    copyKey: "get-involved.get-in-touch.p1",
    email: "jake@2pm.io",
    code: "",
    counter: "",
  },
  {
    titleKey: "get-involved.make-noise.title",
    Icon: Megaphone,
    copyKey: "get-involved.make-noise.p1",
    email: "",
    code: "",
    counter: "1,245,132",
  },
  {
    titleKey: "get-involved.donate.title",
    Icon: Money,
    copyKey: null,
    email: "",
    code: "bc1qg59auj5wp08k9wtxax92w2rxwykeh4z8glxeqw4w5z3dzz47pyrqysreg3",
    counter: "",
  },
] as const;

export const GetInvolved = ({
  btcAddress,
  children,
}: {
  btcAddress?: string;
  children?: ReactNode;
}) => {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const copyTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  useEffect(() => () => clearTimeout(copyTimeout.current), []);

  const copyBtcAddress = async () => {
    if (!btcAddress) {
      return;
    }
    try {
      await navigator.clipboard.writeText(btcAddress);
      setCopied(true);
      clearTimeout(copyTimeout.current);
      copyTimeout.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section>
      <h2 className={css["title"]}>
        <span className={css["slashes"]}>//</span> {t("get-involved.title")}
      </h2>
      <div className={css["root"]}>
        <div className={css["sections"]}>
          {sections.map(({ titleKey, Icon, copyKey, email, code, counter }) => (
            <article className={css["section"]} key={titleKey}>
              <h3 className={css["section-title"]}>
                <span>
                  <span className={css["section-slashes"]}>//</span> {t(titleKey)}
                </span>
                <Icon className={css["section-icon"]} aria-hidden="true" />
              </h3>
              <p className={css["section-copy"]}>
                {counter ? (
                  <>
                    <code className={css["counter"]}>{counter}</code>
                    {copyKey ? t(copyKey) : null}
                    <span className={css["link-separator"]}> | </span>
                    <a className={css["noise-link"]} href="https://2pm.io">
                      https:<span className={css["url-slashes"]}>//</span>2pm.io
                    </a>
                  </>
                ) : code ? (
                  <span className={css["btc-group"]}>
                    <code className={css["btc-address"]}>
                      {btcAddress || code.replace(/./g, "\u00a0")}
                    </code>
                    <span className={css["btc-actions"]}>
                      <span className={css["btc-action"]} aria-disabled="true">
                        <Blocks aria-hidden="true" />{" "}
                        {t("get-involved.donate.action.verify")}
                      </span>
                      <span className={css["link-separator"]}> | </span>
                      <button
                        className={css["btc-action"]}
                        type="button"
                        disabled={!btcAddress}
                        aria-live="polite"
                        onClick={() => void copyBtcAddress()}
                      >
                        {copied ? (
                          <Heart aria-hidden="true" />
                        ) : (
                          <Copy aria-hidden="true" />
                        )}
                        {copied
                          ? t("get-involved.donate.status.copied")
                          : t("get-involved.donate.action.copy")}
                      </button>
                    </span>
                  </span>
                ) : (
                  <>
                    {copyKey ? t(copyKey) : null}
                    {email && (
                      <>
                        <span className={css["link-separator"]}> | </span>
                        <a
                          className={css["email-link"]}
                          href={`mailto:${email}`}
                        >
                          {t("get-involved.get-in-touch.link-text")}
                        </a>
                      </>
                    )}
                  </>
                )}
              </p>
            </article>
          ))}
        </div>
        {children}
      </div>
    </section>
  );
};
