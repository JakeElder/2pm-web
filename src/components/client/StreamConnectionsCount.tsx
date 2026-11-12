"use client";

import { useKv } from "../../lib/use-kv";
import css from "./StreamConnectionsCount.module.css";

export const StreamConnectionsCount = ({
  initialValue,
}: {
  initialValue: number | undefined;
}) => {
  const connections = useKv("/api/stream-connections", initialValue);
  if (connections === undefined) {
    return null;
  }
  return <span className={css.count}>{connections} listening</span>;
};
