import type { ComponentProps } from "react";

import { appDb } from "../../lib/db";
import { EmailDelivery } from "../../lib/email-delivery";
import { getRequestSessionId } from "../../lib/session-request";
import { EmailCollector as ClientEmailCollector } from "../client/EmailCollector";

type ClientEmailCollectorProps = ComponentProps<typeof ClientEmailCollector>;
type EmailCollectorProps = Omit<ClientEmailCollectorProps, "initialState">;

export const EmailCollector = async (props: EmailCollectorProps) => {
  const sessionId = getRequestSessionId();

  const initialEmail = sessionId
    ? await EmailDelivery.latestForSession(appDb, sessionId)
    : null;

  const initialState: ClientEmailCollectorProps["initialState"] =
    initialEmail ?? {
      state: "idle",
      address: "",
      verificationState: "idle",
    };

  return <ClientEmailCollector {...props} initialState={initialState} />;
};
