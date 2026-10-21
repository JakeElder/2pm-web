import { unstable_getRequest } from "waku/router/server";
import { config } from "../lib/config";
import { isSu } from "../lib/su";
import { tParams } from "../lib/i18n/t";

export const getConfig = () => ({ render: "dynamic" as const });

export default function HomePage() {
  const su = isSu(
    config.X_2PM_SU_TOKEN,
    unstable_getRequest().headers.get("x-su-token"),
  );
  return <pre>{tParams("home.su.line", { su: String(su) })}</pre>;
}
