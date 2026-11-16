import type { ComponentProps } from "react";

import { EmailCollector as ClientEmailCollector } from "../client/EmailCollector";

type ClientEmailCollectorProps = ComponentProps<typeof ClientEmailCollector>;

export const idleEmailCollectorState: ClientEmailCollectorProps["initialState"] =
  {
    state: "idle",
    address: "",
    verificationState: "idle",
    resendInSeconds: 0,
  };

export const EmailCollectorLoading = () => {
  return (
    <ClientEmailCollector
      disabled
      loading
      initialState={idleEmailCollectorState}
    />
  );
};
