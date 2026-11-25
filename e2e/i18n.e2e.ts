import { expect, test } from "@playwright/test";

import en from "../src/lib/i18n/messages/en.json" with { type: "json" };
import th from "../src/lib/i18n/messages/th.json" with { type: "json" };
import vi from "../src/lib/i18n/messages/vi.json" with { type: "json" };

const catalogs: Record<string, Record<string, string>> = { en, th, vi };
const text = (key: string, locale: "en" | "th" | "vi" = "en") =>
  catalogs[locale][key] ?? catalogs.en[key] ?? key;

test("detects Thai from the browser without persisting a locale cookie", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ baseURL, locale: "th-TH" });
  const page = await context.newPage();
  try {
    await page.goto("/");

    await expect(page.getByTestId("email-submit")).toHaveText(
      text("email-form.action.submit", "th"),
    );
    await expect(page.getByTestId("language-selector")).toHaveAccessibleName(
      text("language-selector.trigger.aria", "th").replace(
        "{{language}}",
        "Thai",
      ),
    );
    const cookies = await context.cookies();
    expect(
      cookies.find((cookie) => cookie.name === "2pm_locale"),
    ).toBeUndefined();
  } finally {
    await context.close();
  }
});

test("switches between English and Thai and persists the choice", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByTestId("language-selector").click();
  await expect(page.getByRole("link")).toHaveCount(200);
  await page.getByTestId("language-option-th-thailand").click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId("email-submit")).toHaveText(
    text("email-form.action.submit", "th"),
  );
  let cookies = await page.context().cookies();
  expect(cookies.find((cookie) => cookie.name === "2pm_locale")?.value).toBe(
    "th",
  );
  expect(cookies.find((cookie) => cookie.name === "2pm_country")?.value).toBe(
    "th",
  );

  await page.reload();
  await expect(page.getByTestId("email-submit")).toHaveText(
    text("email-form.action.submit", "th"),
  );

  await page.getByTestId("language-selector").click();
  await page.getByTestId("language-option-gb-united-kingdom").click();
  await expect(page.getByTestId("email-submit")).toHaveText(
    text("email-form.action.submit"),
  );
  cookies = await page.context().cookies();
  expect(cookies.find((cookie) => cookie.name === "2pm_locale")?.value).toBe(
    "en",
  );
});

test("switches to a non-emblematic country and persists the pair", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByTestId("language-selector").click();
  await page.getByTestId("language-option-vn-vietnam").click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId("email-submit")).toHaveText(
    text("email-form.action.submit", "vi"),
  );
  const cookies = await page.context().cookies();
  expect(cookies.find((cookie) => cookie.name === "2pm_locale")?.value).toBe(
    "vi",
  );
  expect(cookies.find((cookie) => cookie.name === "2pm_country")?.value).toBe(
    "vn",
  );
});

test("loads language flags in the language popover", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("language-selector").click();

  const dialog = page.getByRole("dialog", {
    name: text("language-selector.dialog.aria"),
  });
  const flags = dialog.locator("img");
  await expect(flags).toHaveCount(200);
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

test("renders sent, delivered, and verified states in Thai", async ({
  page,
}) => {
  const snapshots = [
    {
      state: "sent",
      verificationState: "idle",
      expected: text("email-form.status.sent", "th"),
    },
    {
      state: "delivered",
      verificationState: "idle",
      expected: text("email-form.status.delivered", "th"),
    },
    {
      state: "delivered",
      verificationState: "valid",
      expected: text("email-collector.status.registered", "th"),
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
    await expect(
      page.getByTestId(
        current.verificationState === "valid"
          ? "email-collector-registered"
          : "email-status",
      ),
    ).toHaveText(current.expected);
    await expect(page.getByTestId("email-submit")).toHaveText(
      text("email-form.action.submit", "th"),
    );
  }
});
