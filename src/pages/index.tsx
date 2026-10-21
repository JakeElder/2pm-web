import { unstable_getRequest } from "waku/router/server";
import { isSu } from "../lib/su";

// must stay dynamic: static (SSG) pages are served as assets before
// src/middleware runs, bypassing the auth gate
export const getConfig = () => ({ render: "dynamic" as const });

export default function HomePage() {
  const su = isSu(unstable_getRequest().headers);
  return <pre>su: {su ? "true" : "false"}</pre>;
}
