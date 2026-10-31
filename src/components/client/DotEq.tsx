"use client";

import { useEffect, useState } from "react";

import css from "./DotEq.module.css";

type DotGridProps = {
  levels: number[];
  columns?: number;
  rows?: number;
  dotSize?: number;
  gap?: number;
};

export const DotGrid = ({
  levels,
  columns = levels.length,
  rows = 15,
  dotSize = 3,
  gap = 1,
}: DotGridProps) => {
  return (
    <div className={css["root"]} style={{ gap }} aria-hidden="true">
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

export const DotEq = ({
  columns = 24,
  rows = 15,
  streamUrl = "/api/stream",
}: {
  columns?: number;
  rows?: number;
  streamUrl?: string;
}) => {
  const [levels, setLevels] = useState<number[]>(() => Array(columns).fill(0));

  useEffect(() => {
    let audio: HTMLAudioElement | undefined;
    let context: AudioContext | undefined;
    let frame = 0;
    let starting = false;
    let disposed = false;

    const stopAudio = () => {
      cancelAnimationFrame(frame);
      if (audio) {
        audio.pause();
        audio.src = "";
      }
      if (context) {
        void context.close().catch(() => {});
      }
      audio = undefined;
      context = undefined;
    };

    const start = () => {
      if (starting) {
        return;
      }
      starting = true;
      audio = new Audio(streamUrl);
      audio.preload = "none";
      context = new AudioContext();
      const source = context.createMediaElementSource(audio);
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.75;
      // No destination connection keeps the analysis silent.
      source.connect(analyser);

      const spectrum = new Uint8Array(analyser.frequencyBinCount);
      let current = Array<number>(columns).fill(0);

      const draw = () => {
        analyser.getByteFrequencyData(spectrum);
        const next = [...current];

        const usableBins = Math.floor(
          Math.pow(spectrum.length, (columns - 1) / columns),
        );

        for (let column = 0; column < columns; column++) {
          const from = Math.floor(Math.pow(usableBins, column / columns));
          const to = Math.max(
            Math.floor(Math.pow(usableBins, (column + 1) / columns)),
            from + 1,
          );
          let peak = 0;
          for (let index = from; index < to; index++) {
            peak = Math.max(peak, spectrum[index] ?? 0);
          }

          const raw = Math.min(1, Math.max(0, (peak - 96) / 160));
          next[column] = Math.max(raw, current[column] * 0.88);
        }

        current = next;
        setLevels(next);
        frame = requestAnimationFrame(draw);
      };

      Promise.all([context.resume(), audio.play()])
        .then(() => {
          if (!disposed) {
            frame = requestAnimationFrame(draw);
          }
        })
        .catch(() => {
          starting = false;
          stopAudio();
        });
    };

    window.addEventListener("pointerdown", start);
    window.addEventListener("keydown", start);

    return () => {
      disposed = true;
      window.removeEventListener("pointerdown", start);
      window.removeEventListener("keydown", start);
      stopAudio();
    };
  }, [columns, streamUrl]);

  return <DotGrid levels={levels} columns={columns} rows={rows} />;
};
