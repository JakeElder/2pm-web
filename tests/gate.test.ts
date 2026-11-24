import { beforeEach, describe, expect, mock, test } from "bun:test";
import { Hono } from "hono";

import type { SuVariables } from "../src/lib/su";
import { configWith } from "./mocks/config";

let enabled = false;

mock.module("../src/lib/config", () => ({ config: configWith() }));
mock.module("../src/lib/runtime-config", () => ({
  runtimeConfig: { get: () => enabled },
}));

const { default: su } = await import("../src/middleware/01-su");
const { default: gate } = await import("../src/middleware/02-gate");

const makeApp = () => {
  const app = new Hono<{ Variables: SuVariables }>();
  let downstream = 0;
  app.use("*", su());
  app.use("*", gate());
  app.all("*", (c) => {
    downstream += 1;
    c.header("x-downstream-path", c.req.path);
    return c.text("full app");
  });
  return { app, requests: () => downstream };
};

const suHeaders = { "x-su-token": "su-test" };

beforeEach(() => {
  enabled = false;
});

describe("SU gate middleware", () => {
  test("allows every request while disabled", async () => {
    const { app, requests } = makeApp();
    const response = await app.request("/");
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("full app");
    expect(requests()).toBe(1);
  });

  test("allows the full app with a valid SU header", async () => {
    enabled = true;
    const { app, requests } = makeApp();
    const response = await app.request("/", { headers: suHeaders });
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("full app");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(requests()).toBe(1);
  });

  test.each([undefined, "incorrect"])(
    "rewrites a document request with a missing or incorrect token: %s",
    async (token) => {
      enabled = true;
      const { app, requests } = makeApp();
      const response = await app.request("/?lang=th", {
        headers: token ? { "x-su-token": token } : {},
      });
      expect(response.status).toBe(200);
      expect(response.headers.get("location")).toBeNull();
      expect(response.headers.get("x-downstream-path")).toBe("/maintenance");
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(requests()).toBe(1);
    },
  );

  test("keeps the maintenance page and its RSC route public", async () => {
    enabled = true;
    const { app } = makeApp();
    for (const path of ["/maintenance", "/RSC/R/maintenance.txt?query="]) {
      const response = await app.request(path);
      expect(response.status).toBe(200);
      expect(await response.text()).toBe("full app");
    }
  });

  test("rewrites root RSC requests to the maintenance RSC route", async () => {
    enabled = true;
    const { app, requests } = makeApp();
    const response = await app.request("/RSC/R/_root.txt?query=lang%3Dth");
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-downstream-path")).toBe(
      "/RSC/R/maintenance.txt",
    );
    expect(requests()).toBe(1);
  });

  test.each([
    "/api/counter",
    "/api/runtime-config",
    "/api/email-events",
    "/api/stream-connections",
    "/api/stream-slot",
    "/api/video-slot",
    "/api/hearts",
    "/api/rx-claims",
    "/email-addresses",
    "/email-addresses/verify",
  ])("rejects protected API request %s with 403", async (path) => {
    enabled = true;
    const { app, requests } = makeApp();
    const response = await app.request(path);
    expect(response.status).toBe(403);
    expect(requests()).toBe(0);
  });

  test("rejects mutations, protected pages, and Waku server calls", async () => {
    enabled = true;
    const { app, requests } = makeApp();
    const mutation = await app.request("/", { method: "POST" });
    const page = await app.request("/claim");
    const rscPage = await app.request("/RSC/R/claim.txt?query=");
    const call = await app.request("/RSC/F/src_action.ts%23submit.txt", {
      method: "POST",
    });
    expect(mutation.status).toBe(403);
    expect(page.status).toBe(403);
    expect(rscPage.status).toBe(403);
    expect(call.status).toBe(403);
    expect(requests()).toBe(0);
  });

  test("keeps operational endpoints available", async () => {
    enabled = true;
    const { app } = makeApp();
    for (const path of ["/healthz", "/statusz"]) {
      const response = await app.request(path);
      expect(response.status).toBe(200);
    }
  });

  test("keeps the favicon and built assets available", async () => {
    enabled = true;
    const { app } = makeApp();
    for (const path of ["/favicon.svg", "/assets/maintenance.css"]) {
      const response = await app.request(path);
      expect(response.status).toBe(200);
    }
  });
});
