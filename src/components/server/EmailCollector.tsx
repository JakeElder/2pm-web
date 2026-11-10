import type { ComponentProps } from "react";

import { appDb } from "../../lib/db";
import { EmailDelivery } from "../../lib/email-delivery";
import { logFailure } from "../../lib/failure";
import { getRequestSessionId } from "../../lib/session-request";
import { EmailCollector as ClientEmailCollector } from "../client/EmailCollector";

type ClientEmailCollectorProps = ComponentProps<typeof ClientEmailCollector>;
type EmailCollectorProps = Omit<ClientEmailCollectorProps, "initialState">;

export const EmailCollector = async (props: EmailCollectorProps) => {
  const sessionId = getRequestSessionId();

  let initialEmail: Awaited<
    ReturnType<typeof EmailDelivery.latestForSession>
  > = null;
  if (sessionId) {
    try {
      initialEmail = await EmailDelivery.latestForSession(appDb, sessionId);
    } catch (err) {
      logFailure(err);
    }
  }

  const initialState: ClientEmailCollectorProps["initialState"] =
    initialEmail ?? {
      state: "idle",
      address: "",
      verificationState: "idle",
      resendInSeconds: 0,
    };

  return <ClientEmailCollector {...props} initialState={initialState} />;
};
