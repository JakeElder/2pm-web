import { config } from "../../lib/config";
import { Counter } from "../../lib/counter";
import { appDb } from "../../lib/db";
import { GetInvolved as ClientGetInvolved } from "../client/GetInvolved";

export const GetInvolved = async () => {
  const initialCounter = await Counter.get(appDb);
  return (
    <ClientGetInvolved
      initialCounter={initialCounter}
      capApiEndpoint={config.CAP_SECRET ? config.CAP_API_ENDPOINT : undefined}
    />
  );
};
