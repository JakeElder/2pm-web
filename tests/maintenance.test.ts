import { beforeEach, describe, expect, mock, test } from "bun:test";
import { Hono } from "hono";

let enabled = false;

mock.module("../src/lib/runtime-config", () => ({
  runtimeConfig: { get: () => enabled },
}));

const { default: maintenance } =
  await import("../src/middleware/02-maintenance");

const makeApp = () => {
  const app = new Hono();
  let downstream = 0;
  app.use("*", maintenance());
  app.get("/", (c) => {
    downstream += 1;
    return c.text("ok");
  });
  app.get("/healthz", (c) => {
    downstream += 1;
    return c.text("healthy");
  });
  app.get("/statusz", (c) => {
    downstream += 1;
    return c.text("status");
  });
  app.get("/api/runtime-config", (c) => {
    downstream += 1;
    return c.text("runtime config");
  });
  return { app, requests: () => downstream };
};

beforeEach(() => {
  enabled = false;
});

describe("maintenance middleware", () => {
  test("allows requests while disabled", async () => {
    const { app, requests } = makeApp();
    const response = await app.request("/");
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("ok");
    expect(requests()).toBe(1);
  });

  test("returns 503 with Retry-After while enabled", async () => {
    enabled = true;
    const { app, requests } = makeApp();
    const response = await app.request("/");
    expect(response.status).toBe(503);
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(await response.text()).toBe("maintenance");
    expect(requests()).toBe(0);
  });

  test("keeps operational endpoints available", async () => {
    enabled = true;
    const { app } = makeApp();
    const health = await app.request("/healthz");
    expect(health.status).toBe(200);
    expect(await health.text()).toBe("healthy");
    const status = await app.request("/statusz");
    expect(status.status).toBe(200);
    expect(await status.text()).toBe("status");
    const runtime = await app.request("/api/runtime-config");
    expect(runtime.status).toBe(200);
    expect(await runtime.text()).toBe("runtime config");
  });
});
