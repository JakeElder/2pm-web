import { expect, test } from "@playwright/test";
import { t } from "../src/lib/i18n/t";

test("email submission shows sending then sent", async ({ page }) => {
  let release!: () => void;
  const responseGate = new Promise<void>((resolve) => {
    release = resolve;
  });

  await page.route("**/api/email-events", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/event-stream",
      body: 'data: {"state":"sent"}\n\n',
    }),
  );
  await page.route("**/emails", async (route) => {
    await responseGate;
    await route.fulfill({ status: 202 });
  });

  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("email-address").fill("jake@example.com");

  const submit = page.getByTestId("email-submit");
  await submit.click();

  const status = page.getByTestId("email-state");
  await expect(status).toHaveAttribute("data-state", "sending");
  await expect(status).toHaveText(t("email-form.status.sending"));
  await expect(submit).toBeDisabled();

  release();

  await expect(status).toHaveAttribute("data-state", "sent");
  await expect(status).toHaveText(t("email-form.status.sent"));
});
