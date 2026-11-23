"use client";

import { useCallback, useEffect, useRef } from "react";

import type { VerificationState } from "../../lib/schemas";
import type { CollectorState } from "../ui/EmailCollector";

export type EmailEventSnapshot = {
  state: CollectorState;
  verificationState: VerificationState;
  address?: string;
  resendInSeconds?: number;
};

export const useEmailEventStream = ({
  disabled,
  onSnapshot,
  onFailure,
}: {
  disabled: boolean;
  onSnapshot: (snapshot: EmailEventSnapshot) => void;
  onFailure: () => void;
}) => {
  const events = useRef<EventSource | null>(null);

  const close = useCallback(() => {
    events.current?.close();
    events.current = null;
  }, []);

  const subscribe = useCallback(() => {
    close();
    const es = new EventSource("/api/email-events");
    events.current = es;
    es.onmessage = (event: MessageEvent) => {
      const snapshot = JSON.parse(event.data as string) as EmailEventSnapshot;
      onSnapshot(snapshot);
      if (snapshot.state === "failed") {
        onFailure();
      }
      if (
        snapshot.state === "idle" ||
        snapshot.state === "delivered" ||
        snapshot.state === "failed"
      ) {
        es.close();
        if (events.current === es) {
          events.current = null;
        }
      }
    };
  }, [close, onFailure, onSnapshot]);

  useEffect(() => {
    if (disabled) {
      return;
    }
    subscribe();
    return close;
  }, [disabled, close, subscribe]);

  return { close, subscribe };
};
