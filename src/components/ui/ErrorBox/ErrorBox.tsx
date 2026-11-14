import { Close, Frown } from "pixelarticons/react";

import css from "./ErrorBox.module.css";

export const ErrorBox = ({
  id,
  message,
  testId,
  onClose,
  icon: Icon = Frown,
}: {
  id: string;
  message?: string;
  testId: string;
  onClose: () => void;
  icon?: typeof Frown;
}) => {
  if (!message) {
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
        <span>{message}</span>
      </div>
      <button
        className={css["error-close"]}
        type="button"
        aria-label="close"
        onClick={onClose}
      >
        <Close className={css["error-close-icon"]} aria-hidden="true" />
      </button>
    </div>
  );
};
