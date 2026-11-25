"use client";

import {
  animated,
  easings,
  useReducedMotion,
  useSpring,
  useSpringValue,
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
  <div className={css["section-copy"]}>{children}</div>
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

/** Must settle before COUNTER_POLL_INTERVAL so reel updates remain readable. */
export const COUNTER_TRANSITION_MS = 450;

/** Each digit box is a padlock wheel with three descending 9-0 cycles. Positions
 * only decrease, so one numeric step scrolls one adjacent row, including 9 to 0. */
export const COUNTER_REEL_DIGITS_PER_CYCLE = 10;
export const COUNTER_REEL_CYCLES = 3;
export const COUNTER_REEL_ROWS =
  COUNTER_REEL_CYCLES * COUNTER_REEL_DIGITS_PER_CYCLE;
export const COUNTER_REEL_DIGITS = "9876543210".repeat(COUNTER_REEL_CYCLES);

/** Must match --counter-digit-row, including the digit box's vertical padding. */
export const COUNTER_REEL_ROW_HEIGHT = 36;

const COUNTER_REEL_CONFIG = {
  duration: COUNTER_TRANSITION_MS,
  easing: easings.easeOutQuad,
};

/** Rests in the middle cycle, leaving a full cycle of lower-row headroom before
 * rebase. Row digits descend, hence 10 + (9 - digit). */
export const initialReelPosition = (digit: number): number =>
  COUNTER_REEL_DIGITS_PER_CYCLE + (COUNTER_REEL_DIGITS_PER_CYCLE - 1 - digit);

/** Shifts a bottom-cycle position up by whole cycles. Repeated digits make this
 * invisible while keeping positions bounded as the wheel advances downward. */
export const rebaseReelPosition = (position: number): number => {
  let rebased = position;
  while (rebased < COUNTER_REEL_DIGITS_PER_CYCLE) {
    rebased += COUNTER_REEL_DIGITS_PER_CYCLE;
  }
  return rebased;
};

const reelRowDigit = (row: number): number =>
  (((COUNTER_REEL_DIGITS_PER_CYCLE - 1 - row) % COUNTER_REEL_DIGITS_PER_CYCLE) +
    COUNTER_REEL_DIGITS_PER_CYCLE) %
  COUNTER_REEL_DIGITS_PER_CYCLE;

/** Finds the nearest preceding row showing `digit`, so each numeric step advances
 * one physical row. Call after rebase; unchanged digits would lap a full cycle. */
export const forwardReelTarget = (position: number, digit: number): number => {
  const nextRow = Math.ceil(position) - 1;
  const step =
    (((digit - reelRowDigit(nextRow)) % COUNTER_REEL_DIGITS_PER_CYCLE) +
      COUNTER_REEL_DIGITS_PER_CYCLE) %
    COUNTER_REEL_DIGITS_PER_CYCLE;
  return nextRow - step;
};

/** Shared by SSR and the client spring; decreasing positions move the strip down. */
export const reelTransform = (position: number): string =>
  `translateY(${position * -COUNTER_REEL_ROW_HEIGHT}px)`;

type CounterElementProps = {
  animateMount: boolean;
  immediate: boolean;
};

/** Comma mount choreography: widen, drop and fade, bounce, then settle within
 * COUNTER_POLL_INTERVAL. */
export const COUNTER_COMMA_MOUNT = {
  slotMaxWidthPx: 10,
  widthMs: 200,
  dropMs: 180,
  bounceMs: 60,
  settleMs: 130,
  dropFromPx: -4,
  bouncePx: 1,
};

const useCounterCommaMount = ({
  animateMount,
  immediate,
}: CounterElementProps) => {
  const [mount] = useSpring(() => ({
    from: animateMount
      ? {
          slot: 0,
          opacity: 0,
          y: COUNTER_COMMA_MOUNT.dropFromPx,
        }
      : {
          slot: COUNTER_COMMA_MOUNT.slotMaxWidthPx,
          opacity: 1,
          y: 0,
        },
    to: async (
      next: (props: {
        slot?: number;
        opacity?: number;
        y?: number;
        config?: { duration: number; easing: (t: number) => number };
      }) => Promise<unknown>,
    ) => {
      if (!animateMount) {
        await next({
          slot: COUNTER_COMMA_MOUNT.slotMaxWidthPx,
          opacity: 1,
          y: 0,
        });
        return;
      }
      await next({
        slot: COUNTER_COMMA_MOUNT.slotMaxWidthPx,
        config: {
          duration: COUNTER_COMMA_MOUNT.widthMs,
          easing: easings.easeOutQuad,
        },
      });
      await next({
        opacity: 1,
        y: 0,
        config: {
          duration: COUNTER_COMMA_MOUNT.dropMs,
          easing: easings.easeOutQuad,
        },
      });
      await next({
        y: COUNTER_COMMA_MOUNT.bouncePx,
        config: {
          duration: COUNTER_COMMA_MOUNT.bounceMs,
          easing: easings.easeOutQuad,
        },
      });
      await next({
        y: 0,
        config: {
          duration: COUNTER_COMMA_MOUNT.settleMs,
          easing: easings.easeOutQuad,
        },
      });
    },
    immediate: immediate || !animateMount,
  }));
  return mount;
};

/** Digit mounts reveal vertically without squashing the glyph, then overshoot
 * and settle at exact resting dimensions within COUNTER_POLL_INTERVAL. */
export const COUNTER_NUMBER_MOUNT = {
  revealMs: 250,
  popMs: 120,
  settleMs: 140,
  popScale: 1.08,
};

const useCounterNumberMount = ({
  animateMount,
  immediate,
}: CounterElementProps) => {
  const [mount] = useSpring(() => ({
    from: animateMount ? { reveal: 50, pop: 1 } : { reveal: 0, pop: 1 },
    to: async (
      next: (props: {
        reveal?: number;
        pop?: number;
        config?: { duration: number; easing: (t: number) => number };
      }) => Promise<unknown>,
    ) => {
      if (!animateMount) {
        await next({ reveal: 0, pop: 1 });
        return;
      }
      await next({
        reveal: 0,
        config: {
          duration: COUNTER_NUMBER_MOUNT.revealMs,
          easing: easings.easeOutQuad,
        },
      });
      await next({
        pop: COUNTER_NUMBER_MOUNT.popScale,
        config: {
          duration: COUNTER_NUMBER_MOUNT.popMs,
          easing: easings.easeOutQuad,
        },
      });
      await next({
        pop: 1,
        config: {
          duration: COUNTER_NUMBER_MOUNT.settleMs,
          easing: easings.easeOutQuad,
        },
      });
    },
    immediate: immediate || !animateMount,
  }));
  return mount;
};

type CounterDigitProps = CounterElementProps & {
  character: string;
};

const CounterDigit = ({
  character,
  animateMount,
  immediate,
}: CounterDigitProps) => {
  const digit = Number(character);
  const mount = useCounterNumberMount({ animateMount, immediate });
  const reel = useSpringValue(initialReelPosition(digit));
  const displayed = useRef(digit);

  useEffect(() => {
    if (displayed.current === digit) {
      return;
    }
    displayed.current = digit;
    // Rebase the live position and start in the same tick so an interrupted
    // scroll cannot expose the whole-cycle shift.
    const current = reel.get();
    const rebased = rebaseReelPosition(current);
    if (rebased !== current) {
      reel.set(rebased);
    }
    reel.start({
      to: forwardReelTarget(rebased, digit),
      config: COUNTER_REEL_CONFIG,
      immediate,
    });
  }, [digit, immediate, reel]);

  return (
    <animated.span
      className={css["counter-number"]}
      style={{
        clipPath: mount.reveal.to((v) => `inset(${v}% 0% ${v}% 0%)`),
        transform: mount.pop.to((v) => `scaleY(${v})`),
      }}
    >
      <span className={css["counter-digit-sizer"]}>{character}</span>
      <animated.span
        className={css["counter-reel"]}
        style={{ transform: reel.to(reelTransform) }}
      >
        {Array.from(COUNTER_REEL_DIGITS, (row, index) => (
          <span className={css["counter-reel-digit"]} key={index}>
            {row}
          </span>
        ))}
      </animated.span>
    </animated.span>
  );
};

const CounterComma = (props: CounterElementProps) => {
  const mount = useCounterCommaMount(props);
  return (
    <animated.span
      className={css["counter-comma"]}
      style={{
        maxWidth: mount.slot,
        opacity: mount.opacity,
        y: mount.y,
      }}
    >
      ,
    </animated.span>
  );
};

/** New-length slots and digit/comma type switches mount fresh elements; ordinary
 * digit changes reuse the reel. */
export const isSpawningCounterElement = (
  previousCharacters: string[],
  index: number,
  character: string,
): boolean =>
  index >= previousCharacters.length ||
  (previousCharacters[index] === ",") !== (character === ",");

const CounterDigits = ({
  value,
  immediate,
}: {
  value: number;
  immediate: boolean;
}) => {
  const characters = Array.from(formatCounter(value));
  const previous = useRef(characters);
  useEffect(() => {
    previous.current = characters;
  });

  return (
    <>
      {characters.map((character, index) => {
        const animateMount = isSpawningCounterElement(
          previous.current,
          index,
          character,
        );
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
      {/* Repeated reel glyphs are visual only; expose one formatted value to AT. */}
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
