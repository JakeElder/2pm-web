import { config } from "../../lib/config";
import { Counter } from "../../lib/counter";
import { db } from "../../lib/db";
import { GetInvolved as ClientGetInvolved } from "../client/GetInvolved";

export const GetInvolved = async () => {
  const initialCounter = await Counter.get(db);
  return (
    <ClientGetInvolved
      initialCounter={initialCounter}
      capApiEndpoint={
        config.EMAIL_CAP_ENABLED ? config.CAP_API_ENDPOINT : undefined
      }
    />
  );
};
