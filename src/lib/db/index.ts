import { createRequire } from "node:module";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { config } from "../config";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;

const { Pool, Client } = createRequire(import.meta.url)(
  "pg",
) as typeof import("pg");

export const db = drizzle({
  client: new Pool({ connectionString: config.PG_DSN }),
  schema,
});

export const listen = async (
  channel: string,
  cb: (payload: string) => void,
): Promise<{ unlisten: () => Promise<void> }> => {
  const client = new Client({ connectionString: config.PG_DSN });
  await client.connect();
  await client.query(`LISTEN ${channel}`);
  const handler = (msg: { channel: string; payload?: string }) => {
    if (msg.channel === channel && msg.payload !== undefined) {
      cb(msg.payload);
    }
  };
  client.on("notification", handler);
  return {
    unlisten: async () => {
      client.off("notification", handler);
      await client.query(`UNLISTEN ${channel}`);
      await client.end();
    },
  };
};
