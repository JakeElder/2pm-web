import { SQL } from "bun";
import { drizzle } from "drizzle-orm/bun-sql";
import { config } from "../config";
import * as schema from "./schema";

// Bun.SQL pools internally - one client per process. The schema import
// wires db.query.<table> (relational API) alongside db.select().
export const sql = new SQL(config.PG_DSN);
export const db = drizzle({ client: sql, schema });
