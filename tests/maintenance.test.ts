import { beforeEach, describe, expect, test } from "bun:test";
import { Hono } from "hono";
import maintenance from "../src/middleware/02-maintenance";
import { setMaintenanceMode } from "../src/lib/maintenance";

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
  return { app, requests: () => downstream };
};

beforeEach(() => {
  setMaintenanceMode(false);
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
    setMaintenanceMode(true);
    const { app, requests } = makeApp();
    const response = await app.request("/");
    expect(response.status).toBe(503);
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(await response.text()).toBe("maintenance");
    expect(requests()).toBe(0);
  });

  test("keeps health checks available", async () => {
    setMaintenanceMode(true);
    const { app } = makeApp();
    const response = await app.request("/healthz");
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("healthy");
  });
});
