"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export const useResendCooldown = (initialSeconds: number) => {
  const [resendInSeconds, setResendInSeconds] = useState(initialSeconds);
  const resendAvailableAt = useRef(Date.now() + initialSeconds * 1000);

  const updateResendCooldown = useCallback((seconds: number) => {
    const remaining = Math.max(0, Math.ceil(seconds));
    resendAvailableAt.current = Date.now() + remaining * 1000;
    setResendInSeconds(remaining);
  }, []);

  const resendPending = resendInSeconds > 0;
  useEffect(() => {
    if (!resendPending) {
      return;
    }
    const timer = setInterval(() => {
      setResendInSeconds(
        Math.max(0, Math.ceil((resendAvailableAt.current - Date.now()) / 1000)),
      );
    }, 1000);
    return () => clearInterval(timer);
  }, [resendPending]);

  return { resendInSeconds, updateResendCooldown };
};
