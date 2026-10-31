import { runtimeConfig } from "../../lib/runtime-config";
import { RuntimeConfigProvider } from "../../lib/runtime-config-react";
import { RuntimeConfigConsole } from "../client/RuntimeConfigConsole";

export const RuntimeConfig = () => (
  <RuntimeConfigProvider
    endpoint="/api/runtime-config"
    initialValues={runtimeConfig.get()}
  >
    <RuntimeConfigConsole />
  </RuntimeConfigProvider>
);
