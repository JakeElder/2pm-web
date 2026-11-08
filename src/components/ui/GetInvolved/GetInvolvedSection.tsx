"use client";

import {
  animated,
  easings,
  useReducedMotion,
  useSpring,
  useTransition,
} from "@react-spring/web";
import classNames from "classnames";
import { CheckDouble, Copy } from "pixelarticons/react";
import {
  type AnchorHTMLAttributes,
  type ComponentType,
  type ReactNode,
  type SVGProps,
  useEffect,
  useRef,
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

export const formatCounter = (value: number): string =>
  String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

export const COUNTER_TRANSITION_MS = 450;

type CounterElementProps = {
  animateMount: boolean;
  immediate: boolean;
};

const useCounterElementTransition = ({
  animateMount,
  immediate,
}: CounterElementProps) =>
  useSpring({
    from: animateMount ? { opacity: 0, y: "-100%" } : { opacity: 1, y: "0%" },
    to: { opacity: 1, y: "0%" },
    config: { duration: COUNTER_TRANSITION_MS, easing: easings.easeOutQuad },
    immediate: immediate || !animateMount,
  });

type CounterDigitProps = CounterElementProps & {
  character: string;
};

const CounterDigit = ({
  character,
  animateMount,
  immediate,
}: CounterDigitProps) => {
  const appearance = useCounterElementTransition({ animateMount, immediate });
  const transitions = useTransition(character, {
    initial: null,
    from: { y: "-100%" },
    enter: { y: "0%" },
    leave: { y: "100%" },
    config: { duration: COUNTER_TRANSITION_MS, easing: easings.easeOutQuad },
    immediate,
  });

  return (
    <animated.span className={css["counter-number"]} style={appearance}>
      <span className={css["counter-digit-sizer"]}>{character}</span>
      {transitions((style, item) => (
        <animated.span className={css["counter-digit-frame"]} style={style}>
          {item}
        </animated.span>
      ))}
    </animated.span>
  );
};

const CounterComma = (props: CounterElementProps) => (
  <animated.span
    className={css["counter-comma"]}
    style={useCounterElementTransition(props)}
  >
    ,
  </animated.span>
);

const CounterDigits = ({
  value,
  immediate,
}: {
  value: number;
  immediate: boolean;
}) => {
  const characters = Array.from(formatCounter(value));
  const previousLength = useRef(characters.length);
  useEffect(() => {
    previousLength.current = characters.length;
  }, [characters.length]);

  return (
    <>
      {characters.map((character, index) => {
        const animateMount = index >= previousLength.current;
        return character === "," ? (
          <CounterComma
            animateMount={animateMount}
            immediate={immediate}
            key={index}
          />
        ) : (
          <CounterDigit
            character={character}
            animateMount={animateMount}
            immediate={immediate}
            key={index}
          />
        );
      })}
    </>
  );
};

export const Counter = ({ value }: { value: number }) => {
  const reducedMotion = useReducedMotion();

  return (
    <span className={css["counter-container"]}>
      <code className={css["counter"]} aria-live="polite" aria-atomic="true">
        <span className={css["counter-value"]}>{formatCounter(value)}</span>
        <span aria-hidden="true" className={css["counter-row"]}>
          <CounterDigits value={value} immediate={reducedMotion ?? false} />
        </span>
      </code>
    </span>
  );
};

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
