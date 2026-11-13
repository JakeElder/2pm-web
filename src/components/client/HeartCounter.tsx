"use client";

import { Heart } from "pixelarticons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import css from "./HeartCounter.module.css";

export type HeartCounterProps = {
  total?: number | undefined;
  hearted: boolean;
  disabled?: boolean;
};

type Snapshot = { total: number; hearted: boolean };

const readSnapshot = (body: unknown): Snapshot | undefined => {
  if (typeof body !== "object" || body === null) {
    return undefined;
  }
  const { total, hearted } = body as Record<string, unknown>;
  if (
    typeof total !== "number" ||
    !Number.isSafeInteger(total) ||
    total < 0 ||
    typeof hearted !== "boolean"
  ) {
    return undefined;
  }
  return { total, hearted };
};

export const HeartCounter = ({
  total,
  hearted,
  disabled = false,
}: HeartCounterProps) => {
  const { t } = useTranslation();
  const [value, setValue] = useState(total);
  const [given, setGiven] = useState(hearted);
  const [pending, setPending] = useState(false);

  const toggle = async (): Promise<void> => {
    if (disabled || pending) {
      return;
    }
    setPending(true);
    const previous = { total: value, given };
    const next = !given;
    setValue((previous) => Math.max(0, (previous ?? 0) + (next ? 1 : -1)));
    setGiven(next);
    try {
      const response = await fetch("/api/hearts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ give: next }),
      });
      if (!response.ok) {
        throw new Error(`hearts request failed: ${response.status}`);
      }
      const snapshot = readSnapshot(await response.json());
      if (!snapshot) {
        throw new Error("hearts response rejected");
      }
      setValue(snapshot.total);
      setGiven(snapshot.hearted);
    } catch {
      setValue(previous.total);
      setGiven(previous.given);
    } finally {
      setPending(false);
    }
  };

  return (
    <div className={css.root} data-given={given} data-testid="heart-counter">
      <button
        type="button"
        className={css.button}
        aria-pressed={given}
        aria-label={t("hearts.action.give")}
        aria-busy={pending}
        disabled={disabled}
        onClick={() => void toggle()}
      >
        <Heart width={12} height={12} aria-hidden="true" className={css.icon} />
        <span className={css.count} data-testid="heart-count">
          {value === undefined ? "\u00a0" : value.toLocaleString("en-US")}
        </span>
      </button>
    </div>
  );
};
