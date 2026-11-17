"use client";

import { useEffect, useState } from "react";

/** Subscribes to {"value": number} SSE frames. Invalid payloads never replace
 * the last known good value. */
export const useKv = (endpoint: string, initialValue: number | undefined) => {
  const [value, setValue] = useState(initialValue);

  useEffect(() => {
    const events = new EventSource(endpoint);
    events.onmessage = (event) => {
      try {
        const snapshot = JSON.parse(event.data as string) as {
          value?: unknown;
        };
        const next = snapshot.value;
        if (
          typeof next === "number" &&
          Number.isSafeInteger(next) &&
          next >= 0
        ) {
          setValue(next);
        }
      } catch {}
    };
    return () => events.close();
  }, [endpoint]);

  return value;
};
