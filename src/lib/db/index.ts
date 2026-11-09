import { createRequire } from "node:module";

import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";

import { config } from "../config";
import {
  instrumentPool,
  type PoolName,
  registerPool,
} from "../db-telemetry";
import { Logger } from "../log";

export type Db = NodePgDatabase;

// pg loads through require so the otel pg instrumentation patches it: an
// ESM import of a CJS package bypasses the loader hook (same seam as
// templates.ts; vite's dep scanner also cannot resolve a builtin-style
// import here).
const { Pool } = createRequire(import.meta.url)("pg") as typeof import("pg");

const createPool = (
  name: PoolName,
  max: number,
  connectionTimeoutMillis: number,
  idleTimeoutMillis: number,
) => {
  const pool = new Pool({
    connectionString: config.PG_DSN,
    max,
    idleTimeoutMillis,
    connectionTimeoutMillis,
  });
  pool.on("error", (err) => {
    Logger.event("database.pool.failed", { pool: name, err: String(err) });
  });
  instrumentPool(pool, name);
  registerPool(pool, name);
  return pool;
};

export const appDb = drizzle({
  client: createPool(
    "application",
    config.APP_POOL_MAX,
    config.APP_POOL_CONNECTION_TIMEOUT_MS,
    config.APP_POOL_IDLE_TIMEOUT_MS,
  ),
});
