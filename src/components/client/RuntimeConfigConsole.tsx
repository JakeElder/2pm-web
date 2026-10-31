"use client";

import { useEffect } from "react";

import { useRuntimeConfig } from "../../lib/runtime-config-react";

export const RuntimeConfigConsole = () => {
  const values = useRuntimeConfig();

  useEffect(() => {
    if (process.env.NODE_ENV === "development") {
      console.groupCollapsed(
        "%c Runtime config ",
        "background: #0184bc; color: #fafafa; padding: 2px 6px; border-radius: 3px; font-weight: bold;",
      );
      console.table(values);
      console.groupEnd();
    }
  }, [values]);

  return null;
};
