import { unstable_getRequest } from "waku/router/server";
import { config } from "../lib/config";
import { isSu } from "../lib/su";

// must stay dynamic: static (SSG) pages are served as assets before
// src/middleware runs, bypassing the auth gate
export const getConfig = () => ({ render: "dynamic" as const });

export default function HomePage() {
  const su = isSu(
    config.X_2PM_SU_TOKEN,
    unstable_getRequest().headers.get("x-su-token"),
  );
  return <pre>su: {su ? "true" : "false"}</pre>;
}
