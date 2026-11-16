import { type ComponentProps, Suspense } from "react";

import { appDb } from "../../lib/db";
import { EmailDelivery } from "../../lib/email-delivery";
import { logFailure } from "../../lib/failure";
import { getRequestSessionId } from "../../lib/session-request";
import { EmailCollector as ClientEmailCollector } from "../client/EmailCollector";
import {
  EmailCollectorLoading,
  idleEmailCollectorState,
} from "./EmailCollectorLoading";

type ClientEmailCollectorProps = ComponentProps<typeof ClientEmailCollector>;
type EmailCollectorProps = Omit<
  ClientEmailCollectorProps,
  "initialState" | "initialStatePromise"
>;

const loadInitialState = async (): Promise<
  ClientEmailCollectorProps["initialState"]
> => {
  const sessionId = getRequestSessionId();
  await new Promise((r) => setTimeout(r, 3000));

  let initialEmail: Awaited<ReturnType<typeof EmailDelivery.latestForSession>> =
    null;
  if (sessionId) {
    try {
      initialEmail = await EmailDelivery.latestForSession(appDb, sessionId);
    } catch (err) {
      logFailure(err);
    }
  }

  return initialEmail ?? idleEmailCollectorState;
};

export const EmailCollector = (props: EmailCollectorProps) => {
  return (
    <Suspense fallback={<EmailCollectorLoading copy={props.copy} />}>
      <ClientEmailCollector
        {...props}
        initialState={idleEmailCollectorState}
        initialStatePromise={loadInitialState()}
      />
    </Suspense>
  );
};
