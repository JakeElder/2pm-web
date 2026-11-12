import type { SPEC } from "../../src/lib/env";

type ConfigKey = keyof typeof SPEC;

/**
 * Complete config fixture: mock.module is process-global, so a partial
 * config that wins the registry breaks whichever consumer needs the
 * missing key. Override only what a test varies; the base satisfies
 * every consumer. Getters are copied as descriptors so tests can back
 * a key with mutable state.
 */
const BASE = {
  ABUSE_PROTECTION_LOG_LEVEL: "none",
  APP_POOL_CONNECTION_TIMEOUT_MS: 5_000,
  APP_POOL_IDLE_TIMEOUT_MS: 10_000,
  APP_POOL_MAX: 5,
  ARCJET_ENV: "production",
  ARCJET_KEY: "ajkey_test",
  ARCJET_MODE: "LIVE",
  ARCJET_PROXIES: "",
  CAP_API_ENDPOINT: "https://cap.test/8f97254ef5/",
  CAP_SECRET: "cap-secret",
  CAP_SITEVERIFY_URL: "http://cap.test/8f97254ef5/siteverify",
  COOKIE_SECURE: true,
  COUNTER_POLL_INTERVAL: 1000,
  EMAIL_EVENTS_BEARER_AUTH_TOKEN: "test-token",
  EMAIL_EVENTS_PORT: 8081,
  EMAIL_EVENTS_RECONCILE_INTERVAL_MS: 20_000,
  EMAIL_RESEND_COOLDOWN_MS: 60_000,
  INFRA_KV_DSN: "",
  LOG_LEVEL: "info",
  MAIL_PRODUCER_BEARER_AUTH_TOKEN: "test-token",
  MAIL_PRODUCER_URL: "http://test-mailer",
  OTEL_BAGGAGE_EGRESS_HOSTS: "",
  OTEL_ENABLED: false,
  OTEL_EXPORTER_OTLP_ENDPOINT: "http://collector.test",
  OTEL_PG_ENHANCED_REPORTING: false,
  OTEL_PG_IGNORE_CONNECT_SPANS: false,
  OTEL_PG_SQL_COMMENTER: false,
  OTEL_RESOURCE_ATTRIBUTES: "",
  OTEL_SERVICE_NAME: "2pm-web",
  PGP_CLEARSIGN_PRIVATE_KEY_B64: Buffer.from("test-key").toString("base64"),
  PG_DSN: "postgres://test:test@localhost:5432/test",
  PORT: 3000,
  RUNTIME_CONFIG_BACKEND: "file",
  RUNTIME_CONFIG_FILE: "./runtime.config.json",
  RUNTIME_CONFIG_NAMESPACE: "2pm-web",
  RUNTIME_CONFIG_VALKEY_DSN: "",
  SCTK_VERIFY_GITHUB_PAT: "ghp_test",
  SCTK_VERIFY_ROOT_JSON_URL:
    "https://roots.test/repos/sctk-verify/contents/roots.json",
  STREAM_URL: "http://stream-relay.test/stream",
  SU_AUTH_TOKEN: "su-test",
  TELLER_URL: "http://teller.test",
  APP_VALKEY_DSN:
    "valkey://2pm-web:test-password@x-2pm-web-valkey-svc.test:6379/0",
  WAKU_ALLOWED_HOSTS: "",
} satisfies Record<ConfigKey, unknown>;

export const configWith = (
  overrides: Partial<Record<ConfigKey, unknown>> = {},
) => {
  const config: Record<string, unknown> = { ...BASE };
  for (const key of Reflect.ownKeys(overrides) as string[]) {
    Object.defineProperty(
      config,
      key,
      Object.getOwnPropertyDescriptor(overrides, key) as PropertyDescriptor,
    );
  }
  return config;
};
