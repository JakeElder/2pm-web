import { config } from "../../lib/config";
import { GetInvolved as ClientGetInvolved } from "../client/GetInvolved";

export const GetInvolved = () => (
  <ClientGetInvolved
    capApiEndpoint={
      config.EMAIL_CAP_ENABLED ? config.CAP_API_ENDPOINT : undefined
    }
  />
);
