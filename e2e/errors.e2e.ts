import { expect, test } from "@playwright/test";

test("render failures show the global error fallback", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "ResizeObserver", {
      configurable: true,
      value: class {
        constructor() {
          throw new Error("e2e resize observer failure");
        }
      },
    });
  });

  await page.goto("/");

  await expect(page.getByTestId("error-page")).toBeVisible();
  await expect(page.getByRole("img", { name: "2PM" })).toBeVisible();
  await expect(page.getByText("server overloaded")).toBeVisible();
  await expect(page.getByText("try again soon")).toBeVisible();
  await expect(page.getByTestId("error-page").locator("p svg")).toBeVisible();
});

test("unknown routes render the branded 404 with a not-found response", async ({
  page,
}) => {
  const response = await page.goto("/this-page-does-not-exist");

  expect(response?.status()).toBe(404);
  await expect(page.getByTestId("error-page")).toBeVisible();
  await expect(page.getByRole("img", { name: "2PM" })).toBeVisible();
  await expect(page.getByText("404", { exact: true })).toBeVisible();
  await expect(page.getByTestId("error-page").locator("p svg")).toBeVisible();
});
