import { bool, cleanEnv, num, port, str, type ValidatorSpec } from "envalid";

// Mask a credentialed URL's password, keeping user/host/path visible.
const maskDsn = (v: string): string =>
  v.replace(/(\/\/[^:/]+:)[^@]*@/, "$1****@");

const maskToken = (v: string): string =>
  v.length > 0 ? `[set, ${v.length} chars]` : "[empty]";

/**
 * The envalid spec as data, with per-key maskers for check-env. A key with
 * no masker is non-sensitive and prints in full.
 */
export const SPEC = {
  ABUSE_PROTECTION_LOG_LEVEL: {
    validator: str({ choices: ["none", "debug"], default: "none" }),
  },
  APP_POOL_CONNECTION_TIMEOUT_MS: { validator: num({ default: 5_000 }) },
  APP_POOL_IDLE_TIMEOUT_MS: { validator: num({ default: 10_000 }) },
  APP_POOL_MAX: { validator: num({ default: 5 }) },
  ARCJET_ENV: {
    validator: str({
      choices: ["development", "production"],
      default: "production",
    }),
  },
  ARCJET_KEY: { validator: str({ default: "" }), mask: maskToken },
  ARCJET_MODE: {
    validator: str({ choices: ["DRY_RUN", "LIVE"], default: "LIVE" }),
  },
  ARCJET_PROXIES: { validator: str({ default: "" }) },
  APP_VALKEY_DSN: { validator: str(), mask: maskDsn },
  CAP_API_ENDPOINT: { validator: str({ default: "" }) },
  CAP_SECRET: { validator: str({ default: "" }), mask: maskToken },
  CAP_SITEVERIFY_URL: { validator: str({ default: "" }) },
  COOKIE_SECURE: { validator: bool() },
  COUNTER_POLL_INTERVAL: { validator: num({ default: 1000 }) },
  EMAIL_EVENTS_BEARER_AUTH_TOKEN: { validator: str(), mask: maskToken },
  EMAIL_EVENTS_PORT: { validator: port({ default: 8081 }) },
  EMAIL_EVENTS_RECONCILE_INTERVAL_MS: {
    validator: num({ default: 20_000 }),
  },
  EMAIL_RESEND_COOLDOWN_MS: { validator: num({ default: 60_000 }) },
  INFRA_KV_DSN: { validator: str({ default: "" }), mask: maskDsn },
  LOG_LEVEL: { validator: str({ default: "info" }) },
  MAIL_PRODUCER_BEARER_AUTH_TOKEN: { validator: str(), mask: maskToken },
  MAIL_PRODUCER_URL: { validator: str() },
  OTEL_BAGGAGE_EGRESS_HOSTS: { validator: str({ default: "" }) },
  OTEL_ENABLED: { validator: bool({ default: false }) },
  OTEL_EXPORTER_OTLP_ENDPOINT: { validator: str() },
  OTEL_PG_ENHANCED_REPORTING: { validator: bool({ default: false }) },
  OTEL_PG_IGNORE_CONNECT_SPANS: { validator: bool({ default: false }) },
  OTEL_PG_SQL_COMMENTER: { validator: bool({ default: false }) },
  OTEL_RESOURCE_ATTRIBUTES: { validator: str({ default: "" }) },
  OTEL_SERVICE_NAME: { validator: str({ default: "2pm-web" }) },
  PGP_CLEARSIGN_PRIVATE_KEY_B64: { validator: str(), mask: maskToken },
  PG_DSN: { validator: str(), mask: maskDsn },
  PORT: { validator: port({ default: 3000 }) },
  RUNTIME_CONFIG_BACKEND: {
    validator: str({ choices: ["file", "valkey"], default: "file" }),
  },
  RUNTIME_CONFIG_FILE: {
    validator: str({ default: "./runtime.config.json" }),
  },
  RUNTIME_CONFIG_NAMESPACE: {
    validator: str({ default: "2pm-web" }),
  },
  RUNTIME_CONFIG_VALKEY_DSN: { validator: str({ default: "" }), mask: maskDsn },
  SCTK_VERIFY_GITHUB_PAT: { validator: str(), mask: maskToken },
  SCTK_VERIFY_ROOT_JSON_URL: { validator: str() },
  STREAM_URL: { validator: str() },
  SU_AUTH_TOKEN: { validator: str(), mask: maskToken },
  TELLER_URL: { validator: str() },
  WAKU_ALLOWED_HOSTS: { validator: str({ default: "" }) },
} satisfies Record<
  string,
  { validator: ValidatorSpec<unknown>; mask?: (v: string) => string }
>;

export const VALIDATORS = Object.fromEntries(
  Object.entries(SPEC).map(([k, v]) => [k, v.validator]),
) as { [K in keyof typeof SPEC]: (typeof SPEC)[K]["validator"] };

export const validatorsFor = (env: Record<string, string | undefined>) => {
  const capEnabled = (env.CAP_SECRET ?? "").length > 0;
  const capString = () => (capEnabled ? str() : str({ default: "" }));
  return {
    ...VALIDATORS,
    CAP_API_ENDPOINT: capString(),
    CAP_SITEVERIFY_URL: capString(),
  };
};

export type EnvReportRow = {
  key: string;
  display: string;
  source: "env" | "default" | "missing";
};

export type EnvReport = {
  ok: boolean;
  rows: EnvReportRow[];
  errors: string[];
};

/**
 * Validates env against the config spec and renders it masked. Never throws:
 * invalid env is the report's content, not an exception. Reads the passed
 * object only (defaults to process.env) - deliberately decoupled from
 * lib/config so a broken env cannot crash the reporter.
 */
export const buildEnvReport = (
  env: Record<string, string | undefined> = process.env,
): EnvReport => {
  const errors: string[] = [];
  const validators = validatorsFor(env);
  try {
    // envalid's default reporter process.exit()s - swap it for one that
    // throws so the caller renders the failure instead of dying.
    cleanEnv(env, validators, {
      reporter: ({ errors: errs }) => {
        const msgs = Object.entries(errs).map(([k, e]) => {
          // envalid 8's EnvMissingError.message is the string "undefined";
          // the constructor name is the reliable signal
          const detail =
            e instanceof Error && e.constructor.name === "EnvMissingError"
              ? "required but not set"
              : e instanceof Error
                ? e.message
                : String(e);
          return `${k}: ${detail}`;
        });
        if (msgs.length > 0) {
          throw new Error(msgs.join("; "));
        }
      },
    });
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err));
  }

  const rows = Object.entries(SPEC)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, entry]) => {
      const mask = (entry as { mask?: (v: string) => string }).mask;
      if (env[key] !== undefined) {
        const value = env[key]!;
        return {
          key,
          display: mask ? mask(value) : value,
          source: "env" as const,
        };
      }
      // Absent key: a lone-key validation run succeeds only when the spec
      // carries a default, materializing it for display.
      let def: unknown;
      try {
        def = cleanEnv(
          {},
          { [key]: validators[key as keyof typeof validators] },
          { reporter: () => {} },
        )[key];
      } catch {
        def = undefined;
      }
      if (def !== undefined) {
        return { key, display: String(def), source: "default" as const };
      }
      return { key, display: "(not set)", source: "missing" as const };
    });

  return { ok: errors.length === 0, rows, errors };
};

// Plain by default (log-safe); the CLI passes color: true when on a TTY.
export const renderEnvReport = (
  report: EnvReport,
  opts: { color?: boolean } = {},
): string => {
  const paint = (s: string, code: number): string =>
    opts.color ? `\x1b[${code}m${s}\x1b[0m` : s;
  const width = Math.max(...report.rows.map((r) => r.key.length));
  const lines = report.rows.map((r) => {
    const line = `${r.key.padEnd(width)}  ${r.source.padEnd(7)}  ${r.display}`;
    if (r.source === "env") {
      return paint(line, 34);
    }
    if (r.source === "default") {
      return paint(line, 90);
    }
    return paint(line, 31);
  });
  return lines.join("\n");
};
