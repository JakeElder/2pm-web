"use client";

import { useRuntimeConfig } from "../../lib/runtime-config-react";

export const RuntimeConfigValues = () => {
  const values = useRuntimeConfig();
  return (
    <pre data-testid="runtime-config">{JSON.stringify(values, null, 2)}</pre>
  );
};
