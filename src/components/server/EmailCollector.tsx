import { type ComponentProps, Suspense } from "react";

import { appDb } from "../../lib/db";
import { EmailDelivery } from "../../lib/email-delivery";
import { logFailure } from "../../lib/failure";
import { getRequestSessionId } from "../../lib/session-request";
import { EmailCollector as ClientEmailCollector } from "../client/EmailCollector";
import { EmailCollectorPendingMessage } from "../client/EmailCollectorPendingMessage";
import css from "./EmailCollector.module.css";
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
    <div className={css["root"]}>
      {/* This sibling hydrates while the collector boundary is suspended. */}
      <EmailCollectorPendingMessage settled={initialStatePromise} />
      <Suspense
        fallback={
          <EmailCollectorLoading copy={props.copy} showMessage={false} />
        }
      >
        <ClientEmailCollector
          {...props}
          initialState={idleEmailCollectorState}
          initialStatePromise={initialStatePromise}
        />
      </Suspense>
    </div>
  );
};
