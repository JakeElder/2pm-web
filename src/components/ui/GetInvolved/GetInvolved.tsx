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

import css from "./GetInvolved.module.css";

const sections = [
  {
    title: "get in touch",
    Icon: Mail,
    copy: "email me",
    email: "jake@2pm.io",
    code: "",
    counter: "",
  },
  {
    title: "make some noise",
    Icon: Megaphone,
    copy: " people think big tech sucks",
    email: "",
    code: "",
    counter: "1,245,132",
  },
  {
    title: "donate",
    Icon: Money,
    copy: "",
    email: "",
    code: "bc1qg59auj5wp08k9wtxax92w2rxwykeh4z8glxeqw4w5z3dzz47pyrqysreg3",
    counter: "",
  },
];

export const GetInvolved = ({
  btcAddress,
  children,
}: {
  btcAddress?: string;
  children?: ReactNode;
}) => {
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
        <span className={css["slashes"]}>//</span> get involved
      </h2>
      <div className={css["root"]}>
        <div className={css["sections"]}>
          {sections.map(({ title, Icon, copy, email, code, counter }) => (
            <article className={css["section"]} key={title}>
              <h3 className={css["section-title"]}>
                <span>
                  <span className={css["section-slashes"]}>//</span> {title}
                </span>
                <Icon className={css["section-icon"]} aria-hidden="true" />
              </h3>
              <p className={css["section-copy"]}>
                {counter ? (
                  <>
                    <code className={css["counter"]}>{counter}</code>
                    {copy}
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
                        <Blocks aria-hidden="true" /> verify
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
                        {copied ? "copied" : "copy"}
                      </button>
                    </span>
                  </span>
                ) : (
                  <>
                    {copy}
                    {email && (
                      <>
                        <span className={css["link-separator"]}> | </span>
                        <a
                          className={css["email-link"]}
                          href={`mailto:${email}`}
                        >
                          {email}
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
