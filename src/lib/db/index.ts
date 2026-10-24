import type { SQL as SQLClient } from "bun";
import { drizzle, type BunSQLDatabase } from "drizzle-orm/bun-sql";
import { config } from "../config";
import * as schema from "./schema";

export type Db = BunSQLDatabase<typeof schema>;

// "bun" must not be a static import here: vite's dep scanner and the
// node-based build cannot resolve it. getBuiltinModule leaves nothing to
// resolve; the runtime (bun) provides the module.
const { SQL } = process.getBuiltinModule("bun") as {
  SQL: new (dsn: string) => SQLClient;
};

// Bun.SQL pools internally - one client per process. The schema import
// wires db.query.<table> (relational API) alongside db.select().
export const sql = new SQL(config.PG_DSN);
export const db = drizzle({ client: sql, schema });
