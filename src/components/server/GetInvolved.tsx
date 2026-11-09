import { config } from "../../lib/config";
import { Counter } from "../../lib/counter";
import { GetInvolved as ClientGetInvolved } from "../client/GetInvolved";

export const GetInvolved = async () => {
  const initialCounter = await Counter.get();
  return (
    <ClientGetInvolved
      initialCounter={initialCounter}
      capApiEndpoint={config.CAP_SECRET ? config.CAP_API_ENDPOINT : undefined}
    />
  );
};
