"use client";

import { type Ref, useEffect, useMemo, useRef } from "react";

import { levelsToLit, sharedStreamSession } from "../../lib/stream-session";
import css from "./DotEq.module.css";

type DotGridProps = {
  levels: number[];
  columns?: number;
  rows?: number;
  dotSize?: number;
  gap?: number;
  gridRef?: Ref<HTMLDivElement>;
};

export const DotGrid = ({
  levels,
  columns = levels.length,
  rows = 11,
  dotSize = 3,
  gap = 3,
  gridRef,
}: DotGridProps) => {
  return (
    <div
      className={css["root"]}
      ref={gridRef}
      style={{ gap }}
      data-playing="true"
      aria-hidden="true"
    >
      {Array.from({ length: columns }, (_, column) => {
        const level = levels[column] ?? 0;
        const lit = Math.round(level * rows);

        return (
          <div className={css["column"]} style={{ gap }} key={column}>
            {Array.from({ length: rows }, (_, row) => {
              const active = row < lit;

              return (
                <span
                  className={css["dot"]}
                  data-active={active || undefined}
                  data-dot-eq-dot
                  style={{ width: dotSize, height: dotSize }}
                  key={row}
                />
              );
            })}
          </div>
        );
      })}
    </div>
  );
};

/** Toggles data-active on grid spans to match lit rows, touching only
 *  the columns whose lit count changed since the previous frame. */
export const applyLitToGrid = (
  root: HTMLDivElement,
  lit: number[],
  previous: number[],
) => {
  for (let column = 0; column < lit.length; column++) {
    if (lit[column] === previous[column]) {
      continue;
    }
    previous[column] = lit[column];
    const spans = root.children[column]?.children;
    if (!spans) {
      continue;
    }
    for (let row = 0; row < spans.length; row++) {
      const active = row < (lit[column] ?? 0);
      if (active) {
        spans[row].setAttribute("data-active", "true");
      } else {
        spans[row].removeAttribute("data-active");
      }
    }
  }
};

export const DotEq = ({
  columns = 24,
  rows = 11,
  streamUrl = "/api/stream",
  enabled = true,
}: {
  columns?: number;
  rows?: number;
  streamUrl?: string;
  enabled?: boolean;
}) => {
  const gridRef = useRef<HTMLDivElement | null>(null);
  const litRef = useRef<number[]>(Array(columns).fill(-1));
  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  const grid = useMemo(
    () => (
      <DotGrid
        columns={columns}
        levels={Array(columns).fill(0)}
        rows={rows}
        gridRef={gridRef}
      />
    ),
    [columns, rows],
  );

  useEffect(() => {
    if (!enabled) {
      return;
    }
    litRef.current = Array(columns).fill(-1);
    const session = sharedStreamSession(streamUrl);
    const unsubscribeLevels = session.onLevels((levels) => {
      const root = gridRef.current;
      if (root) {
        applyLitToGrid(
          root,
          levelsToLit(levels, rowsRef.current),
          litRef.current,
        );
      }
    });
    const unsubscribeState = session.onState((state) => {
      const root = gridRef.current;
      if (root) {
        root.dataset.playing = String(state.playing);
      }
    });
    return () => {
      unsubscribeLevels();
      unsubscribeState();
    };
  }, [columns, enabled, streamUrl]);

  return grid;
};
