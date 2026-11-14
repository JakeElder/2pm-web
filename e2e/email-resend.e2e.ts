import { expect, test } from "@playwright/test";

const deliveredSnapshot =
  'data: {"state":"delivered","verificationState":"idle","address":"jake@example.com","resendInSeconds":0}\n\n';

test("the otp input stays mounted while requesting another code", async ({
  page,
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

  let releaseSubmission!: () => void;
  const submissionGate = new Promise<void>((resolve) => {
    releaseSubmission = resolve;
  });
  await page.route("**/email-addresses", async (route) => {
    await submissionGate;
    await route.fulfill({
      status: 202,
      contentType: "application/json",
      body: JSON.stringify({ resendInSeconds: 60 }),
    });
  });

  const runtimeConfigResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/runtime-config" &&
      response.request().method() === "GET",
  );
  await page.goto("/");
  await runtimeConfigResponse;

  const collector = page.getByTestId("email-collector");
  const codeInput = page.getByTestId("verification-code");
  const newCode = page.getByTestId("verification-new-code");
  await expect(codeInput).toBeVisible();
  await expect(newCode).toBeEnabled();

  await newCode.click();
  await expect(codeInput).toBeVisible();
  await expect(codeInput).toBeDisabled();
  await expect(newCode).toBeDisabled();
  await expect(collector).toHaveAttribute("data-state", "delivered");

  releaseSubmission();
  await expect(codeInput).toBeVisible();
  await expect(codeInput).toBeEnabled();
  await expect(collector).toHaveAttribute("data-state", "delivered");
});
