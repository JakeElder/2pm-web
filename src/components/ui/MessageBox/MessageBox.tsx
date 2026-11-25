"use client";

import { Close, InfoBox } from "pixelarticons/react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import css from "./MessageBox.module.css";

export const MessageBox = ({
  id,
  children,
  testId,
  onClose,
  icon: Icon = InfoBox,
  tone = "error",
}: {
  id?: string;
  children?: ReactNode;
  testId: string;
  onClose?: () => void;
  icon?: typeof InfoBox;
  tone?: "error" | "success";
}) => {
  const { t } = useTranslation();
  if (children === undefined || children === null) {
    return null;
  }
  return (
    <div className={`${css["message-row"]} ${css[tone]}`}>
      <div
        className={css["message-box"]}
        id={id}
        role={tone === "error" ? "alert" : "status"}
        data-testid={testId}
      >
        <Icon className={css["message-icon"]} aria-hidden="true" />
        <span>{children}</span>
      </div>
      {onClose && (
        <button
          className={css["message-close"]}
          type="button"
          aria-label={t("language-selector.action.close")}
          onClick={onClose}
        >
          <Close className={css["message-close-icon"]} aria-hidden="true" />
        </button>
      )}
    </div>
  );
};
