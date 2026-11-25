import { expect, test } from "@playwright/test";

import messages from "../src/lib/i18n/messages/en.json" with { type: "json" };

const copy = messages as Record<string, string>;

const deliveredSnapshot =
  'data: {"state":"delivered","verificationState":"idle","address":"jake@example.com","resendInSeconds":0}\n\n';

test("pasting a complete otp submits and renders the verified state", async ({
  page,
  context,
}) => {
  await page.route("**/api/email-events", (route) =>
    route.fulfill({
      status: 200,
      headers: {
        "content-type": "text/event-stream",
        "cache-control": "no-cache",
      },
      body: deliveredSnapshot,
    }),
  );
  await page.route("**/email-addresses/verify", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ state: "valid" }),
    }),
  );

  const runtimeConfigResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/runtime-config" &&
      response.request().method() === "GET",
  );
  await page.goto("/");
  await runtimeConfigResponse;

  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.evaluate(() => navigator.clipboard.writeText("123456"));
  const codeInput = page.getByTestId("verification-code");
  await codeInput.focus();
  await codeInput.press("ControlOrMeta+V");

  const verified = page.getByTestId("verification-verified");
  await expect(verified).toHaveText(
    copy["email-collector.status.email-address-verified"],
  );
  await expect(verified.locator("svg")).toHaveCSS("width", "12px");
  await expect(verified.locator("svg")).toHaveCSS("height", "12px");
  await expect(page.getByTestId("verification-code")).toHaveCount(0);
  await expect(page.getByTestId("email-address")).toBeVisible();
  await expect(page.getByTestId("email-address")).toHaveValue(
    "jake@example.com",
  );
  await expect(page.getByTestId("email-collector-registered")).toHaveText(
    copy["email-collector.status.registered"],
  );
});
