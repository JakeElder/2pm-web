import { createRequire } from "node:module";

import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Client as PgClient } from "pg";

import { config } from "../config";
import { Logger } from "../log";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;

const { Pool, Client } = createRequire(import.meta.url)(
  "pg",
) as typeof import("pg");

const pool = new Pool({ connectionString: config.PG_DSN });
pool.on("error", (err) => {
  Logger.event("database.pool.failed", { err: String(err) });
});

export const db = drizzle({ client: pool, schema });

export const listen = async (
  channel: string,
  cb: (payload: string) => void,
): Promise<{ unlisten: () => Promise<void> }> => {
  let client: PgClient | undefined;
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  const reported = new WeakSet<PgClient>();
  const handler = (msg: { channel: string; payload?: string }) => {
    if (msg.channel === channel && msg.payload !== undefined) {
      cb(msg.payload);
    }
  };
  const report = (err: unknown) => {
    Logger.event("database.listener.failed", { err: String(err) });
  };
  const schedule = () => {
    if (closed || reconnectTimer) {
      return;
    }
    reconnectTimer = setTimeout(() => {
      reconnectTimer = undefined;
      void open().then(
        () => {
          if (!closed) {
            Logger.event("database.listener.reconnected", {});
          }
        },
        () => schedule(),
      );
    }, 1_000);
  };
  const fail = (target: PgClient, err: unknown) => {
    if (!reported.has(target)) {
      reported.add(target);
      report(err);
    }
    if (client === target) {
      client = undefined;
      schedule();
    }
    void target.end().catch(() => {});
  };
  const open = async (): Promise<void> => {
    const next = new Client({ connectionString: config.PG_DSN });
    client = next;
    next.on("notification", handler);
    next.on("error", (err) => fail(next, err));
    try {
      await next.connect();
      await next.query(`LISTEN ${channel}`);
      if (closed) {
        await next.end();
      }
    } catch (err) {
      fail(next, err);
      throw err;
    }
  };

  try {
    await open();
  } catch {
  }

  return {
    unlisten: async () => {
      closed = true;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }
      reconnectTimer = undefined;
      const current = client;
      client = undefined;
      if (!current) {
        return;
      }
      current.off("notification", handler);
      try {
        await current.query(`UNLISTEN ${channel}`);
      } catch (err) {
        report(err);
      }
      try {
        await current.end();
      } catch (err) {
        report(err);
      }
    },
  };
};
