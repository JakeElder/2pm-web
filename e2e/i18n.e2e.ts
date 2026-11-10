import { expect, test } from "@playwright/test";

test("detects Thai from the browser without persisting a locale cookie", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ baseURL, locale: "th-TH" });
  const page = await context.newPage();
  try {
    await page.goto("/");

    await expect(page.getByTestId("email-submit")).toHaveText("ส่ง");
    await expect(page.getByTestId("language-selector")).toHaveText(
      "language: th",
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
  await expect(page.getByTestId("email-submit")).toHaveText("submit");
  await expect(page.getByTestId("language-selector")).toHaveText(
    "language: en",
  );

  await page.getByTestId("language-selector").click();
  await page.getByRole("option", { name: "Thai" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId("email-submit")).toHaveText("ส่ง");
  await expect(page.getByTestId("language-selector")).toHaveText(
    "language: th",
  );
  const cookies = await page.context().cookies();
  expect(cookies.find((cookie) => cookie.name === "2pm_locale")?.value).toBe(
    "th",
  );

  await page.reload();
  await expect(page.getByTestId("email-submit")).toHaveText("ส่ง");

  await page.getByTestId("language-selector").click();
  await page.getByRole("option", { name: "English" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId("email-submit")).toHaveText("submit");
  await expect(page.getByTestId("language-selector")).toHaveText(
    "language: en",
  );
});

test("selects French and Japanese from the language popover", async ({
  page,
}) => {
  await page.goto("/");

  await page.getByTestId("language-selector").click();
  await page.getByRole("option", { name: "French" }).click();
  await expect(page.getByTestId("email-submit")).toHaveText("Envoyer");
  await expect(page.getByTestId("language-selector")).toHaveText(
    "language: fr",
  );

  await page.getByTestId("language-selector").click();
  await page.getByRole("option", { name: "Japanese" }).click();
  await expect(page.getByTestId("email-submit")).toHaveText("送信");
  await expect(page.getByTestId("language-selector")).toHaveText(
    "language: ja",
  );
});

test("loads language flags and applies the modal backdrop", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByTestId("language-selector").click();

  const dialog = page.getByRole("dialog", { name: "Choose a language" });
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
  await expect
    .poll(() =>
      dialog.evaluate((element) => getComputedStyle(element).backdropFilter),
    )
    .toBe("blur(30px)");
});

test("renders sent, delivered, and verified states in Thai", async ({
  page,
}) => {
  const snapshots = [
    { state: "sent", verificationState: "idle", expected: "ส่งแล้ว" },
    {
      state: "delivered",
      verificationState: "idle",
      expected: "ส่งถึงแล้ว",
    },
    {
      state: "delivered",
      verificationState: "valid",
      expected: "ยืนยันแล้ว ✓",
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
    await expect(page.getByTestId("email-submit")).toHaveText("ส่ง");
  }
});
