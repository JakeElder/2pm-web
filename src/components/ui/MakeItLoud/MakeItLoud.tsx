"use client";

import { Close, InfoBox, Loading, Pause, Play } from "pixelarticons/react";
import type { KeyboardEvent, PointerEvent } from "react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { playbackErrorKey } from "../../../lib/playback-error";
import { sharedStreamSession } from "../../../lib/stream-session";
import { useKv } from "../../../lib/use-kv";
import { consumeCapToken } from "../../client/cap";
import { DotEq } from "../../client/DotEq";
import { channelStreamUrl, useStreamChannel } from "../../client/StreamChannel";
import css from "./MakeItLoud.module.css";

const PITCH = 6;
const DOT_RADIUS = 1.5;
// The volume band spans 14 pitches: 13 slider columns between two boundaries.
const COLUMN_COUNT = 13;

export const MakeItLoud = ({
  initialValue,
  initialPlaybackError,
  capApiEndpoint,
}: {
  initialValue?: number;
  initialPlaybackError?: string;
  capApiEndpoint?: string;
}) => {
  const { t } = useTranslation();
  const connections = useKv("/api/stream-connections", initialValue);
  const { setBaseUrl, channel, streamUrl, selectChannel } = useStreamChannel();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(false);
  const [starting, setStarting] = useState(false);
  const [volume, setVolume] = useState(0);
  const [playbackError, setPlaybackError] = useState(initialPlaybackError);
  const playRequestRef = useRef(0);
  const admissionPendingRef = useRef(false);
  const playbackStateRef = useRef({ playing: false, starting: false });
  const volumeRef = useRef(0);

  useEffect(() => {
    if (!streamUrl) {
      return;
    }
    const session = sharedStreamSession(streamUrl);
    return session.onState((state) => {
      playbackStateRef.current = {
        playing: state.playing,
        starting: state.starting,
      };
      volumeRef.current = state.volume;
      setPlaying(state.playing);
      setStarting(state.starting);
      setVolume(state.volume);
    });
  }, [streamUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const band = canvas?.parentElement;
    if (!canvas || !band) {
      return;
    }

    const draw = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (width === 0 || height === 0) {
        return;
      }
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const pixelWidth = Math.round(width * ratio);
      const pixelHeight = Math.round(height * ratio);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      const context = canvas.getContext("2d");
      if (!context) {
        return;
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      const computed = getComputedStyle(band);
      const rows = Math.floor((height - 2 * DOT_RADIUS) / PITCH);
      const topRow = (height - rows * PITCH) / 2;
      const leftCol = DOT_RADIUS;
      const dot = (x: number, y: number) => {
        context.moveTo(x + DOT_RADIUS, y);
        context.arc(x, y, DOT_RADIUS, 0, Math.PI * 2);
      };

      context.globalAlpha = 0.4;
      context.fillStyle = computed.getPropertyValue("--mantle").trim();
      context.beginPath();
      for (let y = topRow; y < height; y += PITCH) {
        for (let x = leftCol; x < width; x += PITCH) {
          dot(x, y);
        }
      }
      context.fill();

      context.globalAlpha = 0.9;
      context.fillStyle = computed.getPropertyValue("--overlay0").trim();
      context.beginPath();
      for (let x = leftCol; x < width; x += PITCH) {
        dot(x, DOT_RADIUS);
      }
      context.fill();

      const volume = band.querySelector<HTMLElement>("[data-dot-volume]");
      if (volume) {
        const bandRect = band.getBoundingClientRect();
        const volumeRect = volume.getBoundingClientRect();
        const sliderLeft =
          Math.ceil((volumeRect.left - bandRect.left - leftCol) / PITCH) *
            PITCH +
          leftCol;
        const sliderRight = sliderLeft + 14 * PITCH;
        const centerY = volumeRect.top - bandRect.top + volumeRect.height / 2;
        const firstRow =
          topRow + Math.round((centerY - topRow - 6) / PITCH) * PITCH;
        const sliderRows = [0, 1, 2].map((row) => firstRow + row * PITCH);
        const level = Math.min(
          COLUMN_COUNT,
          Math.max(0, Math.round(Number(volume.dataset.level ?? "0"))),
        );

        context.globalAlpha = 0.65;
        context.fillStyle = computed.getPropertyValue("--mantle").trim();
        context.beginPath();
        for (let column = level; column < COLUMN_COUNT; column++) {
          for (const y of sliderRows) {
            dot(sliderLeft + (column + 1) * PITCH, y);
          }
        }
        context.fill();

        context.globalAlpha = 0.9;
        context.fillStyle = computed.getPropertyValue("--overlay0").trim();
        context.beginPath();
        for (const y of sliderRows) {
          dot(sliderLeft, y);
          dot(sliderRight, y);
        }
        context.fill();

        context.globalAlpha = 0.6;
        const groups: [string, number, number][] = [
          ["--blue", 0, 9],
          ["--yellow", 9, 11],
          ["--red", 11, 13],
        ];
        for (const [color, from, to] of groups) {
          context.fillStyle = computed.getPropertyValue(color).trim();
          context.beginPath();
          for (let column = from; column < Math.min(level, to); column++) {
            for (const y of sliderRows) {
              dot(sliderLeft + (column + 1) * PITCH, y);
            }
          }
          context.fill();
        }
      }
      context.globalAlpha = 1;
    };

    const resizeObserver = new ResizeObserver(draw);
    resizeObserver.observe(canvas);
    const observer = new MutationObserver(draw);
    observer.observe(band, {
      attributes: true,
      attributeFilter: ["data-level", "class"],
      subtree: true,
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
      subtree: true,
    });
    const darkMode = window.matchMedia("(prefers-color-scheme: dark)");
    darkMode.addEventListener("change", draw);
    draw();
    return () => {
      darkMode.removeEventListener("change", draw);
      resizeObserver.disconnect();
      observer.disconnect();
    };
  }, []);

  const pausePlayback = () => {
    playRequestRef.current += 1;
    admissionPendingRef.current = false;
    if (!streamUrl) {
      return;
    }
    const session = sharedStreamSession(streamUrl);
    session.pause();
    session.setVolume(0);
  };

  const monitorPlayback = (attempt: Promise<void>) => {
    setPlaybackError(undefined);
    void attempt.catch(() => {
      setPlaybackError(playbackErrorKey());
    });
  };

  const startPlayback = async (nextChannel = channel) => {
    const request = ++playRequestRef.current;
    admissionPendingRef.current = true;
    setPlaybackError(undefined);
    try {
      const capToken = await consumeCapToken(capApiEndpoint);
      if (request !== playRequestRef.current) {
        return;
      }
      const response = await fetch("/api/stream-slot", {
        headers: capToken ? { "x-cap-token": capToken } : undefined,
      });
      if (!response.ok) {
        throw new Error("stream admission failed");
      }
      const slot = (await response.json()) as { url?: string };
      if (!slot.url) {
        throw new Error("stream admission returned no URL");
      }
      if (request !== playRequestRef.current) {
        return;
      }
      setBaseUrl(slot.url);
      const url = channelStreamUrl(slot.url, nextChannel);
      const session = sharedStreamSession(url);
      const currentVolume = volumeRef.current;
      if (url !== streamUrl || currentVolume === 0) {
        session.setVolume(currentVolume || 1);
      }
      if (url !== streamUrl) {
        // Guard volume gestures until the replacement session's effect subscribes.
        playbackStateRef.current = { playing: false, starting: true };
      }
      monitorPlayback(session.play());
    } catch {
      if (request === playRequestRef.current) {
        setPlaybackError(playbackErrorKey());
      }
    } finally {
      if (request === playRequestRef.current) {
        admissionPendingRef.current = false;
      }
    }
  };

  const selectStream = (next: "jungle" | "classical") => {
    selectChannel(next);
    void startPlayback(next);
  };

  const togglePlayback = () => {
    if (playing) {
      pausePlayback();
    } else {
      void startPlayback();
    }
  };

  const applyVolume = (column: number) => {
    if (streamUrl) {
      sharedStreamSession(streamUrl).setVolume(column / COLUMN_COUNT);
    }
    const { playing, starting } = playbackStateRef.current;
    if (!playing && !starting && !admissionPendingRef.current) {
      void startPlayback();
    }
  };

  const level = Math.round(volume * COLUMN_COUNT);
  const dragRef = useRef(false);

  const columnFromX = (
    element: HTMLElement,
    clientX: number,
    allowZero: boolean,
  ) => {
    const rect = element.getBoundingClientRect();
    if (allowZero && clientX <= rect.left + 3) {
      return 0;
    }
    if (clientX >= rect.right) {
      return COLUMN_COUNT;
    }
    const fraction = (clientX - rect.left) / rect.width;
    return (
      Math.min(
        COLUMN_COUNT - 1,
        Math.max(0, Math.round(fraction * COLUMN_COUNT - 0.5)),
      ) + 1
    );
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    applyVolume(columnFromX(event.currentTarget, event.clientX, false));
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) {
      return;
    }
    applyVolume(columnFromX(event.currentTarget, event.clientX, true));
  };

  const endDrag = () => {
    dragRef.current = false;
  };

  const setVolumeFromKey = (event: KeyboardEvent<HTMLDivElement>) => {
    let column: number | undefined;
    if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      column = Math.min(COLUMN_COUNT, level + 1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      column = Math.max(0, level - 1);
    } else if (event.key === "Home") {
      column = 0;
    } else if (event.key === "End") {
      column = COLUMN_COUNT;
    }
    if (column === undefined) {
      return;
    }
    event.preventDefault();
    applyVolume(column);
  };

  return (
    <section className={css["root"]}>
      <div
        className={[css["band"], playbackError && css["band-with-error"]]
          .filter(Boolean)
          .join(" ")}
        data-dot-region="make-it-loud"
      >
        <canvas ref={canvasRef} className={css["dots"]} aria-hidden="true" />
        <div className={css["header"]}>
          <h2 className={css["title"]}>
            <span className={css["slashes"]}>//</span> {t("make-it-loud.title")}
          </h2>
          {connections === undefined ? null : (
            <>
              <span className={css["separator"]} aria-hidden="true">
                {"\u2022"}
              </span>
              <span className={css["connections"]}>
                <span className={css["count"]}>
                  {connections.toLocaleString("en-US")}
                </span>{" "}
                {connections === 1
                  ? t("make-it-loud.count.person-connected")
                  : t("make-it-loud.count.people-connected")}
              </span>
            </>
          )}
        </div>
        <div className={css["band-inner"]}>
          <button
            className={css["toggle"]}
            type="button"
            data-testid="stream-playback-toggle"
            disabled={starting}
            aria-busy={starting}
            aria-pressed={playing}
            aria-label={
              starting
                ? t("stream-connections.action.starting")
                : playing
                  ? t("stream-connections.action.pause")
                  : t("stream-connections.action.play")
            }
            onClick={togglePlayback}
          >
            {starting ? (
              <Loading aria-hidden="true" className={css["loading"]} />
            ) : playing ? (
              <Pause aria-hidden="true" />
            ) : (
              <Play aria-hidden="true" />
            )}
          </button>
          <div
            className={css["volume"]}
            data-dot-volume
            data-level={level}
            role="slider"
            tabIndex={0}
            aria-label={t("stream-connections.volume.label")}
            aria-valuemin={0}
            aria-valuemax={COLUMN_COUNT}
            aria-valuenow={level}
            aria-valuetext={`${level} of ${COLUMN_COUNT}`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onLostPointerCapture={endDrag}
            onKeyDown={setVolumeFromKey}
          />
          <div className={css["stream-links"]}>
            <button
              type="button"
              className={
                playing && channel === "jungle" ? css["active"] : undefined
              }
              onClick={() => selectStream("jungle")}
            >
              {t("make-it-loud.action.jungle")}
            </button>
            <button
              type="button"
              className={
                playing && channel === "classical" ? css["active"] : undefined
              }
              onClick={() => selectStream("classical")}
            >
              {t("make-it-loud.action.classical")}
            </button>
            <button type="button" onClick={pausePlayback}>
              {t("make-it-loud.action.later")}
            </button>
          </div>
        </div>
        <div className={css["eq"]}>
          <div className={css["eq-desktop"]}>
            <DotEq streamUrl={streamUrl} rows={11} />
          </div>
          <div className={css["eq-mobile"]}>
            <DotEq streamUrl={streamUrl} rows={8} />
          </div>
        </div>
        {playbackError && (
          <div
            className={css["playback-error"]}
            id="stream-playback-error"
            role="alert"
            data-testid="stream-playback-error"
          >
            <InfoBox
              className={css["playback-error-icon"]}
              aria-hidden="true"
            />
            <span>{t(playbackError)}</span>
            <button
              className={css["playback-error-close"]}
              type="button"
              aria-label={t("language-selector.action.close")}
              onClick={() => setPlaybackError(undefined)}
            >
              <Close
                className={css["playback-error-close-icon"]}
                aria-hidden="true"
              />
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
