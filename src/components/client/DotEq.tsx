"use client";

import { MPEGDecoderWebWorker } from "mpg123-decoder";
import { Volume3, VolumeX } from "pixelarticons/react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { PCMRingBuffer } from "../../lib/pcm-ring-buffer";
import {
  ANALYSER_FFT_SIZE,
  ANALYSER_HOP_SIZE,
  SpectrumAnalyser,
} from "../../lib/spectrum-analyser";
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

export const spectrumTargets = (
  spectrum: ArrayLike<number>,
  columns: number,
  targets = Array<number>(columns).fill(0),
) => {
  targets.fill(0);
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
      const value = spectrum[index];
      if (typeof value === "number") {
        peak = Math.max(peak, value);
      }
    }
    targets[column] = Math.min(1, Math.max(0, (peak - 96) / 160));
  }
  return targets;
};

export const spectrumLevels = (
  spectrum: ArrayLike<number>,
  current: number[],
  columns: number,
) => {
  const targets = spectrumTargets(spectrum, columns);
  return targets.map((target, column) =>
    Math.max(target, (current[column] ?? 0) * 0.88),
  );
};

const delay = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

const BUFFER_SECONDS = 45;
const MAX_READ_AHEAD_SECONDS = 40;
const AUDIO_BUFFER_SECONDS = 2;
const FRAME_INTERVAL_MS = 1000 / 30;

export const DotEq = ({
  columns = 24,
  rows = 15,
  streamUrl = "/api/stream",
  enabled = true,
}: {
  columns?: number;
  rows?: number;
  streamUrl?: string;
  enabled?: boolean;
}) => {
  const { t } = useTranslation();
  const [levels, setLevels] = useState<number[]>(() => Array(columns).fill(0));
  const [playing, setPlaying] = useState(false);
  const toggleMusic = useRef<() => void>(() => {});
  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const controller = new AbortController();
    const decoder = new MPEGDecoderWebWorker({ enableGapless: false });
    const analyser = new SpectrumAnalyser();
    const ring = new PCMRingBuffer(BUFFER_SECONDS * 48_000);
    const pcmWindow = new Float32Array(ANALYSER_FFT_SIZE);
    let context: AudioContext | undefined;
    let output: AudioWorkletNode | undefined;
    let masterGain: GainNode | undefined;
    let audio:
      | {
          startSample: number;
          startTime: number;
          sentSample: number;
        }
      | undefined;
    let audioBusy = false;
    let playRequested = false;
    let audioInitialization: Promise<void> | undefined;
    let disposed = false;
    let animationFrame = 0;
    let lastPublishTime = 0;
    let filled = 0;
    let sampleRate = 0;
    let visualSample = 0;
    const clockAnchorTime = performance.now();
    let current = Array<number>(columns).fill(0);
    let targets = Array<number>(columns).fill(0);
    const publishedLit = Array<number>(columns).fill(-1);
    let playingRef = false;

    const advanceTo = (target: number) => {
      const available = Math.min(Math.floor(target), ring.writeIndex);
      if (available - visualSample > ANALYSER_FFT_SIZE) {
        visualSample = available - ANALYSER_FFT_SIZE;
        filled = 0;
      }
      while (visualSample < available && !disposed) {
        pcmWindow[filled] = ring.at(visualSample);
        filled++;
        visualSample++;
        if (filled === ANALYSER_FFT_SIZE) {
          targets = spectrumTargets(
            analyser.analyze(pcmWindow),
            columns,
            targets,
          );
          pcmWindow.copyWithin(0, ANALYSER_HOP_SIZE);
          filled = ANALYSER_FFT_SIZE - ANALYSER_HOP_SIZE;
        }
      }
    };

    const pumpAudio = () => {
      if (!audio || sampleRate <= 0) {
        return;
      }
      const playedSample =
        audio.startSample +
        Math.max(0, (context!.currentTime - audio.startTime) * sampleRate);
      const sendUntil = playedSample + AUDIO_BUFFER_SECONDS * sampleRate;
      while (
        audio.sentSample < ring.writeIndex &&
        audio.sentSample < sendUntil
      ) {
        const count = Math.min(
          16_384,
          ring.writeIndex - audio.sentSample,
          Math.ceil(sendUntil - audio.sentSample),
        );
        const chunk = ring.read(audio.sentSample, count);
        output!.port.postMessage({ type: "samples", samples: chunk.buffer }, [
          chunk.buffer,
        ]);
        audio.sentSample += count;
      }
    };

    const initializeAudio = async () => {
      if (disposed || sampleRate <= 0 || context) {
        return;
      }
      const initializingContext = new AudioContext({ sampleRate });
      context = initializingContext;
      try {
        await initializingContext.suspend();
        if (disposed) {
          return;
        }
        await initializingContext.audioWorklet.addModule(
          new URL("../../lib/pcm-player-worklet.js", import.meta.url).href,
        );
        if (disposed) {
          return;
        }
        output = new AudioWorkletNode(initializingContext, "pcm-player", {
          numberOfInputs: 0,
          numberOfOutputs: 1,
          outputChannelCount: [2],
        });
        masterGain = initializingContext.createGain();
        masterGain.gain.value = 0;
        output.connect(masterGain);
        masterGain.connect(initializingContext.destination);
      } catch (error) {
        if (context === initializingContext) {
          context = undefined;
          output = undefined;
          masterGain = undefined;
        }
        void initializingContext.close().catch(() => {});
        throw error;
      }
    };

    const startMusic = async () => {
      await audioInitialization;
      if (!context || !output || !masterGain || disposed) {
        return;
      }
      await context.resume();
      if (disposed) {
        return;
      }
      output.port.postMessage({ type: "clear" });
      audio = {
        startSample: visualSample,
        startTime: context.currentTime,
        sentSample: visualSample,
      };
      pumpAudio();
      output.port.postMessage({ type: "start", at: audio.startTime });
      masterGain.gain.cancelScheduledValues(context.currentTime);
      masterGain.gain.setValueAtTime(0, context.currentTime);
      masterGain.gain.linearRampToValueAtTime(1, context.currentTime + 0.01);
      playingRef = true;
      setPlaying(true);
    };

    const pauseMusic = async () => {
      if (!context || !masterGain) {
        return;
      }
      masterGain.gain.cancelAndHoldAtTime(context.currentTime);
      masterGain.gain.linearRampToValueAtTime(0, context.currentTime + 0.02);
      await delay(25);
      if (disposed) {
        return;
      }
      await context.suspend();
      if (disposed) {
        return;
      }
      output?.port.postMessage({ type: "clear" });
      playingRef = false;
      audio = undefined;
      setPlaying(false);
    };

    const syncAudio = async () => {
      audioBusy = true;
      try {
        while (playRequested !== playingRef && !disposed) {
          const wasPlaying = playingRef;
          if (playRequested) {
            await startMusic();
          } else {
            await pauseMusic();
          }
          if (wasPlaying === playingRef) {
            playRequested = playingRef;
          }
        }
      } catch {
        playRequested = playingRef;
      } finally {
        audioBusy = false;
      }
    };

    toggleMusic.current = () => {
      playRequested = !playRequested;
      if (!audioBusy) {
        void syncAudio();
      }
    };

    const render = (timestamp: number) => {
      if (sampleRate > 0) {
        advanceTo(((timestamp - clockAnchorTime) / 1000) * sampleRate);
        pumpAudio();
      }
      for (let column = 0; column < columns; column++) {
        current[column] = Math.max(
          targets[column] ?? 0,
          (current[column] ?? 0) * 0.88,
        );
      }
      const sincePublish = timestamp - lastPublishTime;
      if (sincePublish >= FRAME_INTERVAL_MS) {
        lastPublishTime = timestamp - (sincePublish % FRAME_INTERVAL_MS);
        let changed = false;
        for (let column = 0; column < columns; column++) {
          const lit = Math.round((current[column] ?? 0) * rowsRef.current);
          if (publishedLit[column] !== lit) {
            publishedLit[column] = lit;
            changed = true;
          }
        }
        if (changed) {
          setLevels([...current]);
        }
      }
      animationFrame = requestAnimationFrame(render);
    };

    const consume = ({
      channelData,
      samplesDecoded,
      sampleRate: decodedSampleRate,
    }: {
      channelData: Float32Array[];
      samplesDecoded: number;
      sampleRate: number;
    }) => {
      if (disposed || channelData.length === 0 || decodedSampleRate <= 0) {
        return;
      }
      if (sampleRate > 0 && sampleRate !== decodedSampleRate) {
        throw new Error("stream sample rate changed");
      }
      sampleRate = decodedSampleRate;
      if (!audioInitialization) {
        audioInitialization = initializeAudio();
        void audioInitialization.catch(() => {});
      }
      const count = Math.min(
        samplesDecoded,
        ...channelData.map((channel) => channel.length),
      );
      const mono = new Float32Array(count);
      for (let index = 0; index < count; index++) {
        let sample = 0;
        for (const channel of channelData) {
          sample += channel[index] ?? 0;
        }
        mono[index] = sample / channelData.length;
      }
      ring.write(mono);
    };

    const run = async () => {
      try {
        await decoder.ready;
      } catch {
        return;
      }
      while (!disposed) {
        try {
          const response = await fetch(streamUrl, {
            signal: controller.signal,
          });
          if (!response.ok || !response.body) {
            throw new Error("stream unavailable");
          }
          const reader = response.body.getReader();
          while (!disposed) {
            if (
              sampleRate > 0 &&
              ring.writeIndex - visualSample >
                MAX_READ_AHEAD_SECONDS * sampleRate
            ) {
              await delay(50);
              continue;
            }
            const { done, value } = await reader.read();
            if (done) {
              break;
            }
            if (value) {
              consume(await decoder.decode(value));
            }
          }
        } catch {
          if (disposed) {
            return;
          }
        }
        if (!disposed) {
          await delay(1000);
        }
      }
    };

    animationFrame = requestAnimationFrame(render);
    void run();

    return () => {
      disposed = true;
      playRequested = false;
      playingRef = false;
      setPlaying(false);
      toggleMusic.current = () => {};
      controller.abort();
      cancelAnimationFrame(animationFrame);
      output?.port.postMessage({ type: "clear" });
      void context?.close().catch(() => {});
      void decoder.ready.then(() => decoder.free()).catch(() => {});
    };
  }, [columns, enabled, streamUrl]);

  return (
    <div className={css["player"]}>
      <button
        className={css["play"]}
        type="button"
        aria-label={
          playing ? t("dot-eq.action.mute") : t("dot-eq.action.unmute")
        }
        aria-pressed={playing}
        onClick={() => toggleMusic.current()}
      >
        {playing ? (
          <Volume3 aria-hidden="true" />
        ) : (
          <VolumeX aria-hidden="true" />
        )}
      </button>
      <DotGrid levels={levels} columns={columns} rows={rows} />
    </div>
  );
};
