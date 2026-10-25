import { bool, cleanEnv, str } from "envalid";

// The only process.env read site. Every var is required in every
// environment except LOG_LEVEL; boot fails loudly naming what's missing.
export const config = cleanEnv(process.env, {
  PG_DSN: str(),
  COOKIE_SECURE: bool(),
  TELLER_URL: str(),
  SCTK_VERIFY_ROOT_JSON_URL: str(),
  SCTK_VERIFY_GITHUB_PAT: str(),
  MAILER_URL: str(),
  MAILER_TOKEN: str(),
  EMAIL_EVENTS_TOKEN: str(),
  X_2PM_WEB_SU_TOKEN: str(),
  X_2PM_WEB_PRIVATE_KEY_B64: str(),
  OTEL_ENABLED: bool({ default: false }),
  OTEL_SERVICE_NAME: str({ default: "2pm-web" }),
  OTEL_EXPORTER_OTLP_ENDPOINT: str(),
  LOG_LEVEL: str({ default: "info" }),
  LOG_PRETTY: bool({ default: false }),
});
