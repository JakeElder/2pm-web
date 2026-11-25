import { AsyncLocalStorage } from "node:async_hooks";

import { metrics, type Span } from "@opentelemetry/api";
import type { Pool } from "pg";

export type PoolName = "application";
type PoolOperation = { pool: PoolName; operation: string };

const CONTEXT_KEY = Symbol.for("2pm.db.operation-context");
const processContext = globalThis as typeof globalThis & {
  [CONTEXT_KEY]?: AsyncLocalStorage<PoolOperation>;
};
// The OTel preload and Waku bundle load separate copies; globalThis shares context.
processContext[CONTEXT_KEY] ??= new AsyncLocalStorage<PoolOperation>();
const operationContext = processContext[CONTEXT_KEY];

export const annotatePoolConnection = (span: Span): void => {
  const operation = operationContext.getStore();
  if (!operation) {
    return;
  }
  span.setAttributes({
    "db.pool": operation.pool,
    "db.operation": operation.operation,
    "db.stage": "acquire",
  });
};

const operationForQuery = (query: unknown): string => {
  const text =
    typeof query === "string"
      ? query
      : typeof query === "object" &&
          query !== null &&
          "text" in query &&
          typeof query.text === "string"
        ? query.text
        : "";
  const sql = text.replace(/\s+/g, " ").trim().toLowerCase();
  if (sql.includes("with address as")) {
    return "verification.insert";
  }
  if (sql.startsWith("with existing as") && sql.includes("update emails")) {
    return "email.transition";
  }
  if (sql.includes('from "emails"') && sql.includes("email_addresses")) {
    return "email.snapshot";
  }
  if (sql.includes('"verification_emails"')) {
    return "verification.check";
  }
  if (sql.includes('"sessions"')) {
    return "session";
  }
  if (sql.includes('"app_state"')) {
    return "counter";
  }
  if (sql.startsWith("select")) {
    return "sql.select";
  }
  if (sql.startsWith("insert")) {
    return "sql.insert";
  }
  if (sql.startsWith("update")) {
    return "sql.update";
  }
  if (sql.startsWith("with")) {
    return "sql.with";
  }
  return "sql.other";
};

export const instrumentPool = (pool: Pool, name: PoolName): void => {
  const originalQuery = pool.query;
  pool.query = function (...args: unknown[]) {
    const operation = operationForQuery(args[0]);
    return operationContext.run({ pool: name, operation }, () =>
      Reflect.apply(originalQuery, pool, args),
    );
  } as unknown as Pool["query"];

  const originalConnect = pool.connect;
  pool.connect = function (...args: unknown[]) {
    const run = () => Reflect.apply(originalConnect, pool, args);
    return operationContext.getStore()
      ? run()
      : operationContext.run(
          { pool: name, operation: "pool.transaction" },
          run,
        );
  } as unknown as Pool["connect"];
};

type PoolTelemetryState = {
  pools: Map<PoolName, Pool>;
  started: boolean;
};
const POOL_TELEMETRY_KEY = Symbol.for("2pm.db.pool-telemetry");
const processPoolTelemetry = globalThis as typeof globalThis & {
  [POOL_TELEMETRY_KEY]?: PoolTelemetryState;
};
// Preload and Waku bundle load separate copies; globalThis shares pools and startup.
const telemetry = (processPoolTelemetry[POOL_TELEMETRY_KEY] ??= {
  pools: new Map(),
  started: false,
});

export const registerPool = (pool: Pool, name: PoolName): void => {
  telemetry.pools.set(name, pool);
};

export const startPoolTelemetry = (): void => {
  if (telemetry.started) {
    return;
  }
  telemetry.started = true;
  const meter = metrics.getMeter("2pm-web");
  for (const [metric, read] of [
    ["x_2pm.pool.total", (pool: Pool) => pool.totalCount],
    ["x_2pm.pool.idle", (pool: Pool) => pool.idleCount],
    ["x_2pm.pool.waiting", (pool: Pool) => pool.waitingCount],
    ["x_2pm.pool.max", (pool: Pool) => pool.options.max ?? 0],
  ] as const) {
    meter.createObservableGauge(metric, { unit: "1" }).addCallback((result) => {
      for (const [name, pool] of telemetry.pools) {
        result.observe(read(pool), { pool: name });
      }
    });
  }
};
