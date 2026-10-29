import { expect, test } from "@playwright/test";

test("claim renders automatically once cap is solved", async ({ page }) => {
  const claim = {
    addr: "bc1qtest",
    proof: ["ab".repeat(32)],
    script: "0020" + "ab".repeat(32),
    sig: "-----BEGIN PGP SIGNED MESSAGE-----",
  };
  await page.route("**/api/rx-claims", async (route) => {
    expect(route.request().method()).toBe("POST");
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

  await expect(page.getByTestId("rx-claim")).toHaveText(
    JSON.stringify(claim, null, 2),
  );
});
