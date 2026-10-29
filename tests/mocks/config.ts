/**
 * Complete config fixture: mock.module is process-global, so a partial
 * config that wins the registry breaks whichever consumer needs the
 * missing key. Override only what a test varies; the base satisfies
 * every consumer. Getters are copied as descriptors so tests can back
 * a key with mutable state.
 */
const BASE = {
  ABUSE_PROTECTION_LOG_LEVEL: "info",
  ARCJET_KEY: "ajkey_test",
  ARCJET_MODE: "LIVE",
  ARCJET_PROXIES: "",
  CAP_API_ENDPOINT: "https://cap.test/8f97254ef5/",
  CAP_SECRET: "cap-secret",
  CAP_SITEVERIFY_URL: "http://cap.test/8f97254ef5/siteverify",
  COOKIE_SECURE: true,
  EMAIL_CAP_ENABLED: true,
  EMAIL_EVENTS_BEARER_AUTH_TOKEN: "test-token",
  LOG_LEVEL: "info",
  MAIL_PRODUCER_BEARER_AUTH_TOKEN: "test-token",
  MAIL_PRODUCER_URL: "http://test-mailer",
  PG_DSN: "postgres://test:test@localhost:5432/test",
  SCTK_VERIFY_GITHUB_PAT: "ghp_test",
  SCTK_VERIFY_ROOT_JSON_URL:
    "https://roots.test/repos/sctk-verify/contents/roots.json",
  TELLER_URL: "http://teller.test",
  X_2PM_WEB_PRIVATE_KEY_B64: Buffer.from("test-key").toString("base64"),
  X_2PM_WEB_SU_TOKEN: "su-test",
};

export const configWith = (overrides: Record<string, unknown> = {}) => {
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
