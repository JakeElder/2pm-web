import { appDb } from "../../lib/db";
import { logFailure } from "../../lib/failure";
import { Hearts } from "../../lib/hearts";
import { getRequestSessionId } from "../../lib/session-request";
import { HeartCounter as ClientHeartCounter } from "../client/HeartCounter";

export const HeartCounter = async () => {
  const sessionId = getRequestSessionId();

  let state: { total: number | undefined; hearted: boolean } = {
    total: undefined,
    hearted: false,
  };
  try {
    state = await Hearts.snapshot(appDb, sessionId);
  } catch (err) {
    logFailure(err);
  }

  return <ClientHeartCounter {...state} />;
};
