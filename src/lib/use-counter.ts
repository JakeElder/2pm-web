"use client";

import { useEffect, useState } from "react";

export const useCounter = (initialValue: number) => {
  const [value, setValue] = useState(initialValue);

  useEffect(() => {
    const events = new EventSource("/api/counter");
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
          setValue((previous) => Math.max(previous, next));
        }
      } catch {}
    };
    return () => events.close();
  }, []);

  return value;
};
