import { type ComponentProps, Suspense } from "react";

import { appDb } from "../../lib/db";
import { EmailDelivery } from "../../lib/email-delivery";
import { logFailure } from "../../lib/failure";
import { getRequestSessionId } from "../../lib/session-request";
import { EmailCollectorContainer } from "../client/EmailCollectorContainer";
import { EmailCollectorPendingMessage } from "../client/EmailCollectorPendingMessage";
import {
  type EmailCollectorInitialState,
  idleEmailCollectorState,
} from "../EmailCollectorState";
import * as EmailCollectorUI from "../ui/EmailCollector";

type EmailCollectorContainerProps = ComponentProps<
  typeof EmailCollectorContainer
>;
type EmailCollectorProps = Omit<
  EmailCollectorContainerProps,
  "initialState" | "initialStatePromise"
>;

const loadInitialState = async (): Promise<EmailCollectorInitialState> => {
  const sessionId = getRequestSessionId();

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
  const initialStatePromise = loadInitialState();
  return (
    <EmailCollectorUI.Root>
      {/* The pending-message sibling hydrates while the collector is suspended. */}
      <EmailCollectorPendingMessage settled={initialStatePromise} />
      <Suspense fallback={<EmailCollectorUI.Loading showMessage={false} />}>
        <EmailCollectorContainer
          {...props}
          initialState={idleEmailCollectorState}
          initialStatePromise={initialStatePromise}
        />
      </Suspense>
    </EmailCollectorUI.Root>
  );
};
