import { expect, test } from "bun:test";

import { EVENTS } from "../src/lib/events";

const ENV = {
  PG_DSN: "postgres://user:pass@localhost/db",
  APP_VALKEY_DSN: "valkey://2pm-web:pass@localhost:6379/0",
  COOKIE_SECURE: "false",
  TELLER_URL: "http://teller",
  STREAM_URL: "http://stream-relay/stream",
  SCTK_VERIFY_ROOT_JSON_URL: "https://example.com/roots.json",
  SCTK_VERIFY_GITHUB_PAT: "test",
  MAIL_PRODUCER_URL: "http://mailer",
  MAIL_PRODUCER_BEARER_AUTH_TOKEN: "test",
  EMAIL_EVENTS_BEARER_AUTH_TOKEN: "test",
  CAP_SECRET: "",
  ARCJET_KEY: "",
  SU_AUTH_TOKEN: "test",
  PGP_CLEARSIGN_PRIVATE_KEY_B64: "dGVzdA==",
  OTEL_EXPORTER_OTLP_ENDPOINT: "http://collector",
  OTEL_ENABLED: "false",
  RUNTIME_CONFIG_BACKEND: "file",
};

test("the process backstop logs an unhandled rejection and exits nonzero", () => {
  const proc = Bun.spawnSync(
    [
      "bun",
      "--bun",
      "--preload",
      "./src/instrument.ts",
      "-e",
      "Promise.reject(new Error('boom'))",
    ],
    {
      cwd: `${import.meta.dir}/..`,
      env: { ...process.env, ...ENV, NODE_ENV: "test" },
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  const stdout = proc.stdout.toString();
  expect(proc.stderr.toString()).toBe("");
  expect(proc.exitCode).toBe(1);
  expect(stdout).toContain(EVENTS["process.promise.rejected"].message);
  expect(stdout).toContain("boom");
});

test("startup logs the hydrated runtime config values", () => {
  const proc = Bun.spawnSync(
    [
      "bun",
      "--bun",
      "--preload",
      "./src/instrument.ts",
      "-e",
      "process.exit(0)",
    ],
    {
      cwd: `${import.meta.dir}/..`,
      env: { ...process.env, ...ENV, NODE_ENV: "test" },
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  const stdout = proc.stdout.toString();
  expect(proc.stderr.toString()).toBe("");
  expect(proc.exitCode).toBe(0);
  expect(stdout).toContain(EVENTS["runtime.config.initialized"].message);
  expect(stdout).toContain("maintenance-mode");
  expect(stdout).toContain("capEnabled: false");
  expect(stdout).toContain("arcEnabled: false");
  expect(stdout).toContain("ARCJET_KEY: [empty]");
  expect(stdout).toContain("CAP_SECRET: [empty]");
  expect(stdout).not.toContain("[set, 0 chars]");
  expect(stdout).not.toContain("event.name");
});

test("Logger.event emits registered messages and fields through pino", () => {
  const script = `
    const { Logger } = await import("./src/lib/log.ts");
    Logger.event("email.submission.accepted", { emailId: "test-email" });
    Logger.event("email.submission.failed", { err: "mailer down" });
    Logger.event("runtime.config.changed", { diff: "-false\\n+true" });
  `;
  const proc = Bun.spawnSync(["bun", "--bun", "-e", script], {
    cwd: `${import.meta.dir}/..`,
    env: { ...process.env, ...ENV, NODE_ENV: "test" },
    stdout: "pipe",
    stderr: "pipe",
  });
  const stdout = proc.stdout.toString();
  expect(proc.stderr.toString()).toBe("");
  expect(proc.exitCode).toBe(0);
  expect(stdout).toContain(EVENTS["email.submission.accepted"].message);
  expect(stdout).toContain(EVENTS["email.submission.failed"].message);
  expect(stdout).toContain("test-email");
  expect(stdout).toContain("mailer down");
  expect(stdout).toContain(EVENTS["runtime.config.changed"].message);
  expect(stdout).toContain("diff:\n");
  expect(stdout).toContain("-false");
  expect(stdout).toContain("+true");
  expect(stdout).not.toContain('diff: "-false\\n+true"');
  expect(stdout).not.toContain("event.name");
});

test("production logging emits structured NDJSON without pretty formatting", () => {
  const script = `
    const { Logger } = await import("./src/lib/log.ts");
    Logger.event("email.submission.accepted", { emailId: "test-email" });
  `;
  const proc = Bun.spawnSync(["bun", "--bun", "-e", script], {
    cwd: `${import.meta.dir}/..`,
    env: { ...process.env, ...ENV, NODE_ENV: "production" },
    stdout: "pipe",
    stderr: "pipe",
  });
  expect(proc.stderr.toString()).toBe("");
  expect(proc.exitCode).toBe(0);
  const lines = proc.stdout.toString().trim().split("\n");
  expect(lines).toHaveLength(1);
  const record = JSON.parse(lines[0]);
  expect(record.msg).toBe(EVENTS["email.submission.accepted"].message);
  expect(record.emailId).toBe("test-email");
  expect(record["event.name"]).toBe("email.submission.accepted");
});

test("abuse evaluation logging is independent of the global log level", () => {
  const script = `
    const { Logger } = await import("./src/lib/log.ts");
    Logger.abuseProtectionEvaluated({
      operation: "email-addresses.request-code",
      provider: "cap",
      outcome: "allowed",
    });
    Logger.abuseProtectionFailed({
      operation: "email-addresses.request-code",
      provider: "arcjet",
      outcome: "failed_open",
      err: "decision_error",
    });
  `;
  const run = (level: string) =>
    Bun.spawnSync(["bun", "--bun", "-e", script], {
      cwd: `${import.meta.dir}/..`,
      env: {
        ...process.env,
        ...ENV,
        LOG_LEVEL: "info",
        ABUSE_PROTECTION_LOG_LEVEL: level,
        NODE_ENV: "test",
      },
      stdout: "pipe",
      stderr: "pipe",
    });

  const debug = run("debug");
  expect(debug.stderr.toString()).toBe("");
  expect(debug.exitCode).toBe(0);
  expect(debug.stdout.toString()).toContain(
    EVENTS["abuse.protection.evaluated"].message,
  );
  expect(debug.stdout.toString()).toContain(
    EVENTS["abuse.protection.failed"].message,
  );

  const none = run("none");
  expect(none.stderr.toString()).toBe("");
  expect(none.exitCode).toBe(0);
  expect(none.stdout.toString()).not.toContain(
    EVENTS["abuse.protection.evaluated"].message,
  );
  expect(none.stdout.toString()).toContain(
    EVENTS["abuse.protection.failed"].message,
  );
});
