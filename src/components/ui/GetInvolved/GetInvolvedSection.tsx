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

// Must stay comfortably below COUNTER_POLL_INTERVAL so a reel scroll
// settles before the next value can arrive.
export const COUNTER_TRANSITION_MS = 450;

// The digit reel is a padlock wheel: each digit box holds one static strip
// of three repeated 9-0 cycles and the track only ever scrolls DOWN to
// lower rows, so the old glyph exits the bottom while the next enters from
// above. One numeric step of the digit is exactly one adjacent row, so
// 9 -> 0 is the neighboring zero, never a sweep through the cycle.
export const COUNTER_REEL_DIGITS_PER_CYCLE = 10;
export const COUNTER_REEL_CYCLES = 3;
export const COUNTER_REEL_ROWS =
  COUNTER_REEL_CYCLES * COUNTER_REEL_DIGITS_PER_CYCLE;
export const COUNTER_REEL_DIGITS = "9876543210".repeat(COUNTER_REEL_CYCLES);

// Must match --counter-digit-row in GetInvolved.module.css: one reel row is
// exactly the digit box's clip height.
export const COUNTER_REEL_ROW_HEIGHT = 36;

const COUNTER_REEL_CONFIG = {
  duration: COUNTER_TRANSITION_MS,
  easing: easings.easeOutQuad,
};

// Rows count digits down, so digit d rests in the middle cycle at row
// 10 + (9 - d), leaving a full cycle of headroom below before the next
// rebase.
export const initialReelPosition = (digit: number): number =>
  COUNTER_REEL_DIGITS_PER_CYCLE + (COUNTER_REEL_DIGITS_PER_CYCLE - 1 - digit);

// Shift a position up one cycle while it sits in the bottom cycle. The
// repeated cycles make the shift invisible; it keeps positions bounded as
// the wheel only ever advances to lower rows.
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

// The nearest row before `position` (positions only decrease; lower row
// indexes sit visually above) that shows `digit`, so the wheel advances one
// physical row per numeric step of the digit. Callers skip unchanged
// digits, which would lap a full cycle; call only after rebaseReelPosition
// so the answer stays inside the strip.
export const forwardReelTarget = (position: number, digit: number): number => {
  const nextRow = Math.ceil(position) - 1;
  const step =
    (((digit - reelRowDigit(nextRow)) % COUNTER_REEL_DIGITS_PER_CYCLE) +
      COUNTER_REEL_DIGITS_PER_CYCLE) %
    COUNTER_REEL_DIGITS_PER_CYCLE;
  return nextRow - step;
};

// Single home for the strip transform: SSR renders it from the initial
// position and the client spring interpolates through the same math. The
// position falls as the wheel advances, so the track translates downward.
export const reelTransform = (position: number): string =>
  `translateY(${position * -COUNTER_REEL_ROW_HEIGHT}px)`;

type CounterElementProps = {
  animateMount: boolean;
  immediate: boolean;
};

// Spawning commas: the slot widens from its center first, then the glyph
// drops in from 4px above while fading in; the fade completes at touchdown,
// and only then does the position bounce and settle. The whole sequence
// stays inside COUNTER_POLL_INTERVAL.
export const COUNTER_COMMA_MOUNT = {
  slotMaxWidthPx: 10, // above the resting comma's ~5px glyph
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

// Spawning digit boxes: opacity stays 1 - the box reveals vertically from
// its center (a clip, so the glyph is never squashed), then its edges
// bounce with a brief scale overshoot. Ends at exact resting dimensions,
// and the whole sequence stays inside COUNTER_POLL_INTERVAL.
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
    // Rebase off the live position so the new target stays inside the strip;
    // set + start share one tick, keeping the cycle shift invisible when an
    // update interrupts a scroll in flight.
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

// A slot beyond the previous value's length, or one that switched between
// digit and comma, mounts a fresh element and plays its spawn transition.
// Plain digit changes stay with the reel.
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
  label: string;
  onClick: () => void;
};

export const CopyButton = ({ copied, label, onClick }: CopyButtonProps) => (
  <button
    className={css["copy-button"]}
    type="button"
    aria-label={label}
    aria-live="polite"
    onClick={onClick}
  >
    {copied ? <CheckDouble aria-hidden="true" /> : <Copy aria-hidden="true" />}
    {copied && "copied"}
  </button>
);

type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement>;

export const Link = ({ children, ...props }: LinkProps) => (
  <a {...props} className={css["link"]}>
    {children}
  </a>
);
