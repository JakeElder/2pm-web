"use client";

import { useRuntimeConfig } from "../../lib/runtime-config-react";

export const RuntimeConfigValues = () => {
  const maintenanceMode = useRuntimeConfig("maintenance-mode");
  return (
    <pre data-testid="runtime-config">
      {JSON.stringify({ "maintenance-mode": maintenanceMode }, null, 2)}
    </pre>
  );
};
