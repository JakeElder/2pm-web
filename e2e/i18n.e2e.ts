import { expect, test } from "@playwright/test";

import messages from "../src/lib/i18n/messages/en.json";

const copy = messages as Record<string, string>;
const text = (key: string) => copy[key] ?? key;

test("detects Thai from the browser without persisting a locale cookie", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ baseURL, locale: "th-TH" });
  const page = await context.newPage();
  try {
    await page.goto("/");

    await expect(page.getByTestId("email-submit")).toHaveText(
      text("email-form.action.submit"),
    );
    await expect(page.getByTestId("language-selector")).toHaveText(
      text("language-selector.trigger.label"),
    );
    const cookies = await context.cookies();
    expect(
      cookies.find((cookie) => cookie.name === "2pm_locale"),
    ).toBeUndefined();
  } finally {
    await context.close();
  }
});

test("switches through a clean redirect and persists the explicit choice", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByTestId("email-submit")).toHaveText(
    text("email-form.action.submit"),
  );
  await expect(page.getByTestId("language-selector")).toHaveText(
    text("language-selector.trigger.label"),
  );

  await page.getByTestId("language-selector").click();
  await page.getByRole("option", { name: "Thai" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId("email-submit")).toHaveText(
    text("email-form.action.submit"),
  );
  await expect(page.getByTestId("language-selector")).toHaveText(
    text("language-selector.trigger.label"),
  );
  const cookies = await page.context().cookies();
  expect(cookies.find((cookie) => cookie.name === "2pm_locale")?.value).toBe(
    "th",
  );

  await page.reload();
  await expect(page.getByTestId("email-submit")).toHaveText(
    text("email-form.action.submit"),
  );

  await page.getByTestId("language-selector").click();
  await page.getByRole("option", { name: "English" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId("email-submit")).toHaveText(
    text("email-form.action.submit"),
  );
  await expect(page.getByTestId("language-selector")).toHaveText(
    text("language-selector.trigger.label"),
  );
});

test("selects French and Japanese from the language popover", async ({
  page,
}) => {
  await page.goto("/");

  await page.getByTestId("language-selector").click();
  await page.getByRole("option", { name: "French" }).click();
  await expect(page.getByTestId("email-submit")).toHaveText(
    text("email-form.action.submit"),
  );
  await expect(page.getByTestId("language-selector")).toHaveText(
    text("language-selector.trigger.label"),
  );

  await page.getByTestId("language-selector").click();
  await page.getByRole("option", { name: "Japanese" }).click();
  await expect(page.getByTestId("email-submit")).toHaveText(
    text("email-form.action.submit"),
  );
  await expect(page.getByTestId("language-selector")).toHaveText(
    text("language-selector.trigger.label"),
  );
});

test("loads language flags in the language popover", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("language-selector").click();

  const dialog = page.getByRole("dialog", {
    name: text("language-selector.dialog.aria"),
  });
  const flags = dialog.locator("img");
  await expect(flags.first()).toBeVisible();
  await expect
    .poll(() =>
      flags.evaluateAll((images) =>
        images.every(
          (image) =>
            image instanceof HTMLImageElement &&
            image.complete &&
            image.naturalWidth > 0,
        ),
      ),
    )
    .toBe(true);
});

test("renders sent, delivered, and verified states in the selected locale", async ({
  page,
}) => {
  const snapshots = [
    {
      state: "sent",
      verificationState: "idle",
      expected: text("email-form.status.sent"),
    },
    {
      state: "delivered",
      verificationState: "idle",
      expected: text("email-form.status.delivered"),
    },
    {
      state: "delivered",
      verificationState: "valid",
      expected: text("email-form.status.verified"),
    },
  ] as const;
  let snapshot: (typeof snapshots)[number] = snapshots[0];

  await page.route("**/api/email-events", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "text/event-stream",
      body: `data: ${JSON.stringify({ ...snapshot, address: "jake@example.com" })}\n\n`,
    });
  });

  await page.goto("/?lang=th");
  for (const current of snapshots) {
    snapshot = current;
    if (current !== snapshots[0]) {
      await page.reload();
    }
    await expect(page.getByTestId("email-status")).toHaveText(current.expected);
    await expect(page.getByTestId("email-submit")).toHaveText(
      text("email-form.action.submit"),
    );
  }
});
