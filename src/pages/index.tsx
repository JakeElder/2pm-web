import { unstable_getRequest } from "waku/router/server";
import { isSu } from "../lib/su";
import { tParams } from "../lib/i18n/t";

export const getConfig = () => ({ render: "dynamic" as const });

export default function HomePage() {
  const su = isSu(unstable_getRequest().headers);
  return <pre>{tParams("home.su.line", { su: String(su) })}</pre>;
}
