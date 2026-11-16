import type { ComponentProps } from "react";

import { EmailCollector as ClientEmailCollector } from "../client/EmailCollector";

type ClientEmailCollectorProps = ComponentProps<typeof ClientEmailCollector>;
type EmailCollectorLoadingProps = Pick<ClientEmailCollectorProps, "copy">;

export const idleEmailCollectorState: ClientEmailCollectorProps["initialState"] =
  {
    state: "idle",
    address: "",
    verificationState: "idle",
    resendInSeconds: 0,
  };

export const EmailCollectorLoading = ({ copy }: EmailCollectorLoadingProps) => {
  return (
    <ClientEmailCollector
      disabled
      loading
      initialState={idleEmailCollectorState}
      copy={copy}
    />
  );
};
