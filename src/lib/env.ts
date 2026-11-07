import { bool, cleanEnv, num, port, str, type ValidatorSpec } from "envalid";

const maskDsn = (v: string): string =>
  v.replace(/(\/\/[^:/]+:)[^@]*@/, "$1****@");

const maskToken = (v: string): string => `[set, ${v.length} chars]`;

export const SPEC = {
  ABUSE_PROTECTION_LOG_LEVEL: {
    validator: str({ choices: ["none", "debug"], default: "none" }),
  },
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
  CAP_API_ENDPOINT: { validator: str({ default: "" }) },
  CAP_SECRET: { validator: str({ default: "" }), mask: maskToken },
  CAP_SITEVERIFY_URL: { validator: str({ default: "" }) },
  COOKIE_SECURE: { validator: bool() },
  COUNTER_POLL_INTERVAL: { validator: num({ default: 5000 }) },
  EMAIL_CAP_ENABLED: { validator: bool({ default: true }) },
  EMAIL_EVENTS_BEARER_AUTH_TOKEN: { validator: str(), mask: maskToken },
  EMAIL_EVENTS_PORT: { validator: port({ default: 8081 }) },
  LOG_LEVEL: { validator: str({ default: "info" }) },
  MAIL_PRODUCER_BEARER_AUTH_TOKEN: { validator: str(), mask: maskToken },
  MAIL_PRODUCER_URL: { validator: str() },
  OTEL_ENABLED: { validator: bool({ default: false }) },
  OTEL_EXPORTER_OTLP_ENDPOINT: { validator: str() },
  OTEL_RESOURCE_ATTRIBUTES: { validator: str({ default: "" }) },
  OTEL_SERVICE_NAME: { validator: str({ default: "2pm-web" }) },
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
  TELLER_URL: { validator: str() },
  WAKU_ALLOWED_HOSTS: { validator: str({ default: "" }) },
  X_2PM_WEB_PRIVATE_KEY_B64: { validator: str(), mask: maskToken },
  X_2PM_WEB_SU_TOKEN: { validator: str(), mask: maskToken },
} satisfies Record<
  string,
  { validator: ValidatorSpec<unknown>; mask?: (v: string) => string }
>;

export const VALIDATORS = Object.fromEntries(
  Object.entries(SPEC).map(([k, v]) => [k, v.validator]),
) as { [K in keyof typeof SPEC]: (typeof SPEC)[K]["validator"] };

export const validatorsFor = (env: Record<string, string | undefined>) => {
  const disabled = ["false", "f", "no", "off", "0"].includes(
    env.EMAIL_CAP_ENABLED ?? "",
  );
  const capString = () => (disabled ? str({ default: "" }) : str());
  return {
    ...VALIDATORS,
    CAP_API_ENDPOINT: capString(),
    CAP_SITEVERIFY_URL: capString(),
    CAP_SECRET: capString(),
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

export const buildEnvReport = (
  env: Record<string, string | undefined> = process.env,
): EnvReport => {
  const errors: string[] = [];
  const validators = validatorsFor(env);
  try {
    cleanEnv(env, validators, {
      reporter: ({ errors: errs }) => {
        const msgs = Object.entries(errs).map(([k, e]) => {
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
