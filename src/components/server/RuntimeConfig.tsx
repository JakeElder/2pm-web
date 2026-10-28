import { runtimeConfig } from "../../lib/runtime-config";
import { RuntimeConfigProvider } from "../../lib/runtime-config-react";
import { RuntimeConfigValues } from "../client/RuntimeConfigValues";

export const RuntimeConfig = () => (
  <RuntimeConfigProvider
    endpoint="/api/runtime-config"
    initialValues={runtimeConfig.get()}
  >
    <RuntimeConfigValues />
  </RuntimeConfigProvider>
);
