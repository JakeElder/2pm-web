import classNames from "classnames";
import { CheckDouble, Copy } from "pixelarticons/react";
import {
  type AnchorHTMLAttributes,
  type ComponentType,
  type ReactNode,
  type SVGProps,
} from "react";
import { useTranslation } from "react-i18next";

import css from "./GetInvolved.module.css";

type ChildrenProps = {
  children: ReactNode;
};

type SectionProps = ChildrenProps & {
  className?: string;
};

export const Section = ({ children, className }: SectionProps) => (
  <article className={[css["section"], className].filter(Boolean).join(" ")}>
    {children}
  </article>
);

export const Header = ({ children }: ChildrenProps) => (
  <h3 className={css["section-title"]}>{children}</h3>
);

export const Heading = ({ children }: ChildrenProps) => (
  <span>
    <span className={css["section-slashes"]}>//</span> {children}
  </span>
);

export const Body = ({ children }: ChildrenProps) => (
  <p className={css["section-copy"]}>{children}</p>
);

export const Muted = ({ children }: ChildrenProps) => (
  <span className={css["muted"]}>{children}</span>
);

type IconProps = {
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  small?: boolean;
};

export const Icon = ({ icon: IconComponent, small }: IconProps) => (
  <IconComponent
    className={[css["section-icon"], small && css["small-icon"]]
      .filter(Boolean)
      .join(" ")}
    aria-hidden="true"
  />
);

export const InlineIcon = ({ icon: IconComponent }: IconProps) => (
  <IconComponent className={css["inline-icon"]} aria-hidden="true" />
);

const formatCounter = (value: number): string =>
  String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

export const Counter = ({ value }: { value: number }) => (
  <span className={css["counter-container"]}>
    <code className={css["counter"]} aria-live="polite" aria-atomic="true">
      {Array.from(formatCounter(value), (character, index) => (
        <span
          className={classNames({
            [css["counter-number"]]: character !== ",",
            [css["counter-comma"]]: character === ",",
          })}
          key={index}
        >
          {character}
        </span>
      ))}
    </code>
  </span>
);

export const Separator = () => (
  <span className={css["link-separator"]}> | </span>
);

export const UrlSlashes = () => <span className={css["url-slashes"]}>//</span>;

type CopyButtonProps = {
  copied: boolean;
  labelKey: string;
  onClick: () => void;
};

export const CopyButton = ({ copied, labelKey, onClick }: CopyButtonProps) => {
  const { t } = useTranslation();
  return (
    <button
      className={css["copy-button"]}
      type="button"
      aria-label={t(labelKey)}
      aria-live="polite"
      onClick={onClick}
    >
      {copied ? (
        <CheckDouble aria-hidden="true" />
      ) : (
        <Copy aria-hidden="true" />
      )}
      {copied && t("get-involved.donate.status.copied")}
    </button>
  );
};

type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement>;

export const Link = ({ children, ...props }: LinkProps) => (
  <a {...props} className={css["link"]}>
    {children}
  </a>
);
