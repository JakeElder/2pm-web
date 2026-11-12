"use client";

import { useTranslation } from "react-i18next";

import { useKv } from "../../lib/use-kv";
import css from "./StreamConnectionsCount.module.css";

export const StreamConnectionsCount = ({
  initialValue,
}: {
  initialValue: number | undefined;
}) => {
  const { t } = useTranslation();
  const connections = useKv("/api/stream-connections", initialValue);
  if (connections === undefined) {
    return null;
  }
  return (
    <span className={css.count}>
      {t("stream-connections.count.listening", { connections })}
    </span>
  );
};
