import { expect, test } from "bun:test";
import { EVENTS } from "../src/lib/events";

const ENV = {
  PG_DSN: "postgres://user:pass@localhost/db",
  COOKIE_SECURE: "false",
  TELLER_URL: "http://teller",
  SCTK_VERIFY_ROOT_JSON_URL: "https://example.com/roots.json",
  SCTK_VERIFY_GITHUB_PAT: "test",
  MAILER_URL: "http://mailer",
  MAIL_PRODUCER_BEARER_AUTH_TOKEN: "test",
  EMAIL_EVENTS_BEARER_AUTH_TOKEN: "test",
  X_2PM_WEB_SU_TOKEN: "test",
  X_2PM_WEB_PRIVATE_KEY_B64: "dGVzdA==",
  OTEL_EXPORTER_OTLP_ENDPOINT: "http://collector",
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
  expect(stdout).toContain("process.promise.rejected");
  expect(stdout).toContain("boom");
});

test("Logger.event emits through pino with the registered level and fields", () => {
  const script = `
    const { Logger } = await import("./src/lib/log.ts");
    Logger.event("email.submission.accepted", { emailId: "test-email" });
    Logger.event("email.submission.failed", { err: "mailer down" });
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
  expect(stdout).toContain("event.name");
});
