"use client";

import { Loading, Pause, Play } from "pixelarticons/react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { sharedStreamSession } from "../../lib/stream-session";
import { useKv } from "../../lib/use-kv";
import css from "./StreamConnectionsCount.module.css";

export const StreamConnectionsCount = ({
  initialValue,
  streamUrl,
}: {
  initialValue: number | undefined;
  streamUrl: string;
}) => {
  const { t } = useTranslation();
  const connections = useKv("/api/stream-connections", initialValue);
  const [playing, setPlaying] = useState(false);
  const [starting, setStarting] = useState(false);
  const [volume, setVolume] = useState(0);
  const [volumeMode, setVolumeMode] = useState<"software" | "hardware">(
    "software",
  );

  useEffect(() => {
    const session = sharedStreamSession(streamUrl);
    return session.onState((state) => {
      setPlaying(state.playing);
      setStarting(state.starting);
      setVolume(state.volume);
      setVolumeMode(state.volumeMode);
    });
  }, [streamUrl]);

  const togglePlayback = () => {
    const session = sharedStreamSession(streamUrl);
    if (playing) {
      session.pause();
    } else {
      if (volume === 0) {
        session.setVolume(1);
      }
      void session.play().catch(() => {});
    }
  };

  return (
    <div className={css.block}>
      {connections === undefined ? null : (
        <span className={css.count}>
          {connections === 1
            ? t("stream-connections.count.person-connected", {
                connections: connections.toLocaleString("en-US"),
              })
            : t("stream-connections.count.people-connected", {
                connections: connections.toLocaleString("en-US"),
              })}
        </span>
      )}
      <div className={css.controls}>
        <button
          className={css.toggle}
          type="button"
          disabled={starting}
          aria-busy={starting}
          aria-label={
            starting
              ? t("stream-connections.action.starting")
              : playing
                ? t("stream-connections.action.pause")
                : t("stream-connections.action.play")
          }
          aria-pressed={playing}
          onClick={togglePlayback}
        >
          {starting ? (
            <Loading aria-hidden="true" className={css.loading} />
          ) : playing ? (
            <Pause aria-hidden="true" />
          ) : (
            <Play aria-hidden="true" />
          )}
        </button>
        {volumeMode === "software" ? (
          <input
            className={css.volume}
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={volume}
            aria-label={t("stream-connections.volume.label")}
            onPointerDown={() => {
              const session = sharedStreamSession(streamUrl);
              void session.play().catch(() => {});
            }}
            onChange={(event) => {
              const next = Number(event.target.value);
              const session = sharedStreamSession(streamUrl);
              session.setVolume(next);
              void session.play().catch(() => {});
            }}
          />
        ) : null}
      </div>
    </div>
  );
};
