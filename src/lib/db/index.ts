import { SQL } from "bun";
import { drizzle } from "drizzle-orm/bun-sql";
import { config } from "../config";
import * as schema from "./schema";

export const sql = new SQL(config.PG_DSN);
export const db = drizzle({ client: sql, schema });
