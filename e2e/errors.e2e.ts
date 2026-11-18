import { expect, test } from "@playwright/test";

import messages from "../src/lib/i18n/messages/en.json" with { type: "json" };

const copy = messages as Record<string, string>;
const text = (key: string) => copy[key] ?? key;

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
  await expect(
    page.getByText(text("error-page.heading.server-overloaded")),
  ).toBeVisible();
  await expect(
    page.getByText(text("error-page.subheading.try-again-soon")),
  ).toBeVisible();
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
