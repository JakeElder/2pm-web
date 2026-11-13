import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

import { expect, test } from "@playwright/test";

import { RUNTIME_CONFIG_FILE } from "./constants";

const path = RUNTIME_CONFIG_FILE;
const write = async (enabled: boolean) => {
  const off = {
    mode: "off",
    points: 10,
    durationSeconds: 600,
    blockDurationSeconds: 0,
  };
  await writeFile(
    path,
    JSON.stringify({
      "maintenance-mode": enabled,
      "rate-limit.email-addresses.request-code": off,
      "rate-limit.api.rx-claims": off,
      "rate-limit.hearts.click": off,
    }),
  );
};

test("runtime config updates through the public stream", async ({ page }) => {
  await mkdir(dirname(path), { recursive: true });
  await write(false);
  try {
    const streamResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/runtime-config" &&
        response.request().method() === "GET",
    );
    await page.goto("/");
    expect((await streamResponse).status()).toBe(200);

    const value = page.getByTestId("runtime-config");
    await expect(value).toHaveText(/"maintenance-mode":\s*false/);
    await write(true);
    await expect(value).toHaveText(/"maintenance-mode":\s*true/);
    await write(false);
    await expect(value).toHaveText(/"maintenance-mode":\s*false/);
  } finally {
    await rm(path, { force: true });
  }
});
