import type { ComponentProps } from "react";

import { EmailCollector as ClientEmailCollector } from "../client/EmailCollector";

type ClientEmailCollectorProps = ComponentProps<typeof ClientEmailCollector>;
type EmailCollectorLoadingProps = Pick<
  ClientEmailCollectorProps,
  "showMessage"
>;

export const idleEmailCollectorState: ClientEmailCollectorProps["initialState"] =
  {
    state: "idle",
    address: "",
    verificationState: "idle",
    resendInSeconds: 0,
  };

export const EmailCollectorLoading = ({
  showMessage,
}: EmailCollectorLoadingProps) => {
  return (
    <ClientEmailCollector
      disabled
      loading
      showMessage={showMessage}
      initialState={idleEmailCollectorState}
    />
  );
};
