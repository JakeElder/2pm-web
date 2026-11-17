"use client";

import { Close, Frown } from "pixelarticons/react";
import { useTranslation } from "react-i18next";

import css from "./ErrorBox.module.css";

export const ErrorBox = ({
  id,
  errorKey,
  testId,
  onClose,
  icon: Icon = Frown,
}: {
  id: string;
  errorKey?: string;
  testId: string;
  onClose: () => void;
  icon?: typeof Frown;
}) => {
  const { t } = useTranslation();
  if (!errorKey) {
    return null;
  }
  return (
    <div className={css["error-row"]}>
      <div
        className={css["error-box"]}
        id={id}
        role="alert"
        data-testid={testId}
      >
        <Icon className={css["error-icon"]} aria-hidden="true" />
        <span>{t(errorKey)}</span>
      </div>
      <button
        className={css["error-close"]}
        type="button"
        aria-label={t("language-selector.action.close")}
        onClick={onClose}
      >
        <Close className={css["error-close-icon"]} aria-hidden="true" />
      </button>
    </div>
  );
};
