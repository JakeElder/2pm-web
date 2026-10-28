import { RuntimeConfigValues } from "../client/RuntimeConfigValues";
import { runtimeConfig } from "../../lib/runtime-config";
import { RuntimeConfigProvider } from "../../lib/runtime-config-react";

export const RuntimeConfig = () => (
  <RuntimeConfigProvider
    endpoint="/api/runtime-config"
    initialValues={{
      "maintenance-mode": runtimeConfig.get("maintenance-mode"),
    }}
  >
    <RuntimeConfigValues />
  </RuntimeConfigProvider>
);
