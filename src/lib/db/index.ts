import { createRequire } from "node:module";

import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";

import { config } from "../config";
import { Logger } from "../log";
import { createListen } from "./listen";

export type Db = NodePgDatabase;

// pg loads through require so the otel pg instrumentation patches it: an
// ESM import of a CJS package bypasses the loader hook (same seam as
// templates.ts; vite's dep scanner also cannot resolve a builtin-style
// import here).
const { Pool, Client } = createRequire(import.meta.url)(
  "pg",
) as typeof import("pg");

const pool = new Pool({
  connectionString: config.PG_DSN,
  max: config.PG_POOL_MAX,
  idleTimeoutMillis: config.PG_POOL_IDLE_TIMEOUT_MS,
  connectionTimeoutMillis: config.PG_POOL_CONNECTION_TIMEOUT_MS,
});
pool.on("error", (err) => {
  Logger.event("database.pool.failed", { err: String(err) });
});

// The pool serves all drizzle queries; one per process.
export const db = drizzle({ client: pool });

// One shared LISTEN connection per channel routes session-keyed email events
// to their in-process SSE subscriber instead of scanning every open stream.
export const listen = createListen(
  () => new Client({ connectionString: config.PG_DSN }),
  undefined,
  (payload) => {
    try {
      const parsed = JSON.parse(payload) as { sessionId?: unknown };
      return typeof parsed.sessionId === "string"
        ? parsed.sessionId
        : undefined;
    } catch {
      return undefined;
    }
  },
);
