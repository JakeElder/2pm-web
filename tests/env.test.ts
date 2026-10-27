import { describe, expect, test } from "bun:test";
import { buildEnvReport, renderEnvReport } from "../src/lib/env";

const VALID = {
  PG_DSN: "postgres://test:test@10.10.0.30:5432/2pm_web?sslmode=disable",
  RUNTIME_CONFIG_REDIS_DSN: "redis://test:test@10.10.0.160:6379/0",
  COOKIE_SECURE: "true",
  TELLER_URL: "http://teller-svc.teller.svc.cluster.local",
  SCTK_VERIFY_ROOT_JSON_URL: "https://example.com/roots.json",
  SCTK_VERIFY_GITHUB_PAT: "github_pat_test",
  MAILER_URL: "http://producer",
  MAIL_PRODUCER_BEARER_AUTH_TOKEN: "a".repeat(32),
  EMAIL_EVENTS_BEARER_AUTH_TOKEN: "b".repeat(32),
  X_2PM_WEB_SU_TOKEN: "c".repeat(32),
  X_2PM_WEB_PRIVATE_KEY_B64: "ZGV2LWtleQ==",
  OTEL_EXPORTER_OTLP_ENDPOINT: "http://10.10.0.141:4318",
};

describe("buildEnvReport", () => {
  test("masks secrets, prints config in full, marks defaults", () => {
    const report = buildEnvReport(VALID);
    expect(report.ok).toBe(true);
    const rows = Object.fromEntries(report.rows.map((r) => [r.key, r]));

    expect(rows.PG_DSN.display).toBe(
      "postgres://test:****@10.10.0.30:5432/2pm_web?sslmode=disable",
    );
    expect(rows.MAIL_PRODUCER_BEARER_AUTH_TOKEN.display).toBe(
      "[set, 32 chars]",
    );
    expect(rows.RUNTIME_CONFIG_REDIS_DSN.display).toBe(
      "redis://test:****@10.10.0.160:6379/0",
    );
    expect(rows.RUNTIME_CONFIG_BACKEND.display).toBe("file");
    expect(rows.TELLER_URL.display).toBe(
      "http://teller-svc.teller.svc.cluster.local",
    );
    expect(rows.OTEL_ENABLED).toEqual({
      key: "OTEL_ENABLED",
      display: "false",
      source: "default",
    });
    expect(rows.PG_DSN.source).toBe("env");
  });

  test("never throws: missing vars are reported, not fatal", () => {
    const report = buildEnvReport({});
    expect(report.ok).toBe(false);
    expect(report.errors.length).toBeGreaterThan(0);
    const pg = report.rows.find((r) => r.key === "PG_DSN")!;
    expect(pg.source).toBe("missing");
  });

  test("defaults still materialize when another var fails validation", () => {
    const report = buildEnvReport({});
    const rows = Object.fromEntries(report.rows.map((r) => [r.key, r]));
    expect(rows.OTEL_ENABLED).toEqual({
      key: "OTEL_ENABLED",
      display: "false",
      source: "default",
    });
    expect(rows.LOG_LEVEL.display).toBe("info");
    expect(rows.OTEL_RESOURCE_ATTRIBUTES).toEqual({
      key: "OTEL_RESOURCE_ATTRIBUTES",
      display: "",
      source: "default",
    });
    expect(report.errors.join()).not.toContain("undefined");
  });

  test("render keeps secret material out of the output", () => {
    const out = renderEnvReport(buildEnvReport(VALID));
    const dsnCredentials = VALID.PG_DSN.match(/\/\/([^@]+)@/)![1];
    expect(out).not.toContain(dsnCredentials);
    expect(out).not.toContain("github_pat_test");
    const redisCredentials = VALID.RUNTIME_CONFIG_REDIS_DSN.match(
      /\/\/([^@]+)@/,
    )![1];
    expect(out).not.toContain(redisCredentials);
    expect(out).not.toContain("ZGV2LWtleQ==");
    expect(out).toContain("postgres://test:****@10.10.0.30");
  });
});
