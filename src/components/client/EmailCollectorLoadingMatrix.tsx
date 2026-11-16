"use client";

import { DotMatrix } from "dot-anime-react";
import { useSyncExternalStore } from "react";

import css from "../server/EmailCollector.module.css";

const loadingSequence = [
  [0, 1, 2],
  [1, 2, 3],
  [2, 3, 4],
  [3, 4, 5],
  [4, 5, 6],
  [3, 4, 5],
  [2, 3, 4],
  [1, 2, 3],
];

const subscribeToReducedMotion = (onChange: () => void) => {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const noReducedMotion = () => false;

export const EmailCollectorLoadingMatrix = () => {
  const reduceMotion = useSyncExternalStore(
    subscribeToReducedMotion,
    prefersReducedMotion,
    noReducedMotion,
  );

  return (
    <span className={css["loading-track"]} aria-hidden="true">
      <DotMatrix
        sequence={loadingSequence}
        cols={7}
        rows={1}
        dotSize={3}
        gap={3}
        interval={120}
        shape="circle"
        color="var(--base)"
        inactiveColor="color-mix(in srgb, var(--base) 15%, transparent)"
        active={!reduceMotion}
      />
    </span>
  );
};
