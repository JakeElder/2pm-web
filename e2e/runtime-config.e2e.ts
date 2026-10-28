import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { expect, test } from "@playwright/test";

const path = process.env.RUNTIME_CONFIG_FILE ?? "./tmp/runtime-config.json";
const write = async (enabled: boolean) => {
  await writeFile(path, JSON.stringify({ "maintenance-mode": enabled }));
};

test("maintenance mode updates through the public runtime config stream", async ({
  page,
}) => {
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
    await expect(value).toHaveText('{"maintenance-mode":false}');
    await write(true);
    await expect(value).toHaveText('{"maintenance-mode":true}');
    await write(false);
    await expect(value).toHaveText('{"maintenance-mode":false}');
  } finally {
    await write(false);
  }
});
