import { afterEach, describe, expect, test } from "bun:test";

import { GET } from "../src/pages/_api/statusz";

const originalBuildVersion = process.env.BUILD_VERSION;

afterEach(() => {
  if (originalBuildVersion === undefined) {
    delete process.env.BUILD_VERSION;
  } else {
    process.env.BUILD_VERSION = originalBuildVersion;
  }
});

describe("GET /statusz", () => {
  test("reports the local build by default", async () => {
    delete process.env.BUILD_VERSION;
    const response = GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ build: "development" });
  });

  test("reports the deployed build version", async () => {
    process.env.BUILD_VERSION = "6ac13f2";
    const response = GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ build: "6ac13f2" });
  });
});
