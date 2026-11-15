"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

type Status = "loading" | "ready" | "error";

export const VideoLoop = () => {
  const { t } = useTranslation();
  const [url, setUrl] = useState<string>();
  const [status, setStatus] = useState<Status>("loading");
  const [message, setMessage] = useState(t("video-loop.status.loading"));

  useEffect(() => {
    const abort = new AbortController();
    const load = async () => {
      try {
        const response = await fetch("/api/video-slot", {
          cache: "no-store",
          signal: abort.signal,
        });
        if (!response.ok) {
          setStatus("error");
          setMessage(
            response.status === 503
              ? t("video-loop.error.capacity")
              : t("video-loop.error.unavailable-status", {
                  status: response.status,
                }),
          );
          return;
        }
        const slot = (await response.json()) as { url?: unknown };
        if (typeof slot.url !== "string") {
          setStatus("error");
          setMessage(t("video-loop.error.unavailable"));
          return;
        }
        setUrl(
          `${slot.url}/loop?controls=false&muted=true&autoplay=true&playsInline=true&disablepictureinpicture=true`,
        );
      } catch (err) {
        if (abort.signal.aborted) {
          return;
        }
        setStatus("error");
        setMessage(t("video-loop.error.unavailable"));
      }
    };
    void load();
    return () => abort.abort();
  }, []);

  return (
    <main
      style={{
        position: "fixed",
        zIndex: 1,
        inset: 0,
        overflow: "hidden",
        background: "#000",
        color: "#fff",
      }}
    >
      {url ? (
        <iframe
          src={url}
          title={t("video-loop.iframe.title")}
          aria-hidden="true"
          tabIndex={-1}
          allow="autoplay; fullscreen"
          allowFullScreen
          onLoad={() => setStatus("ready")}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            border: 0,
            pointerEvents: "none",
          }}
        />
      ) : null}
      {status !== "ready" ? (
        <p
          role={status === "error" ? "alert" : "status"}
          style={{
            position: "absolute",
            zIndex: 1,
            inset: "50% 1rem auto",
            margin: 0,
            textAlign: "center",
            transform: "translateY(-50%)",
          }}
        >
          {message}
        </p>
      ) : null}
    </main>
  );
};
