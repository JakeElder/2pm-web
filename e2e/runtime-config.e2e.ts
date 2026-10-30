import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

import { expect, test } from "@playwright/test";

import { RUNTIME_CONFIG_FILE } from "./constants";

const path = RUNTIME_CONFIG_FILE;
const write = async (enabled: boolean, lane = "mailpace") => {
  await writeFile(
    path,
    JSON.stringify({ "maintenance-mode": enabled, "mail-lane": lane }),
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
    await expect(value).toHaveText(/"mail-lane":\s*"mailpace"/);
    await write(true);
    await expect(value).toHaveText(/"maintenance-mode":\s*true/);
    await write(false, "king");
    await expect(value).toHaveText(/"maintenance-mode":\s*false/);
    await expect(value).toHaveText(/"mail-lane":\s*"king"/);
    await write(false, "maileroo");
    await expect(value).toHaveText(/"mail-lane":\s*"maileroo"/);
  } finally {
    await rm(path, { force: true });
  }
});
