import { expect, test } from "@playwright/test";

import messages from "../src/lib/i18n/messages/en.json" with { type: "json" };

const copy = messages as Record<string, string>;

test("claim renders on request when Cap is disabled", async ({ page }) => {
  const claim = {
    script: "0020" + "ab".repeat(32),
    proof: ["ab".repeat(32)],
    addr: "bc1qtest",
    sig: "-----BEGIN PGP SIGNED MESSAGE-----",
  };
  let claimRequests = 0;
  await page.route("**/api/rx-claims", async (route) => {
    claimRequests += 1;
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toEqual({});
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(claim),
    });
  });

  const runtimeConfigResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/runtime-config" &&
      response.request().method() === "GET",
  );
  await page.goto("/");
  expect((await runtimeConfigResponse).status()).toBe(200);
  expect(claimRequests).toBe(0);
  await expect(
    page.getByRole("button", { name: copy["get-involved.donate.action.qr"] }),
  ).toBeDisabled();

  await page
    .getByRole("button", {
      name: copy["get-involved.donate.action.get-btc-rx"],
    })
    .click();
  await expect(page.getByText(claim.addr, { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: copy["get-involved.donate.action.get-btc-rx"],
    }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: copy["get-involved.donate.action.qr"] })
    .click();
  await expect(
    page.getByRole("img", {
      name: copy["get-involved.donate.qr.alt"],
    }),
  ).toBeVisible();
  await page
    .getByRole("button", {
      name: copy["get-involved.donate.action.verify"],
    })
    .click();
  await expect(
    page.getByRole("img", {
      name: copy["get-involved.donate.qr.alt"],
    }),
  ).toHaveCount(0);
  await expect(page.getByTestId("rx-claim")).toHaveText(
    JSON.stringify(claim, null, 2),
  );
  await page
    .getByRole("button", { name: copy["get-involved.donate.action.qr"] })
    .click();
  await expect(page.getByTestId("rx-claim")).toHaveCount(0);
  await expect(
    page.getByRole("img", {
      name: copy["get-involved.donate.qr.alt"],
    }),
  ).toBeVisible();
  expect(claimRequests).toBe(1);
});
