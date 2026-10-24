import type { SQL as SQLClient } from "bun";
import { drizzle, type BunSQLDatabase } from "drizzle-orm/bun-sql";
import { config } from "../config";
import * as schema from "./schema";

export type Db = BunSQLDatabase<typeof schema>;

const { SQL } = process.getBuiltinModule("bun") as {
  SQL: new (dsn: string) => SQLClient;
};

export const sql = new SQL(config.PG_DSN);
export const db = drizzle({ client: sql, schema });
