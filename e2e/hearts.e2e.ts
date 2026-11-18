import { expect, test } from "@playwright/test";

import messages from "../src/lib/i18n/messages/en.json" with { type: "json" };

const copy = messages as Record<string, string>;

// Streamed snapshots briefly coexist with the suspended fallback; the resolved
// instance is always last in DOM order.
const heartButton = (page: import("@playwright/test").Page) =>
  page.getByRole("button", { name: copy["hearts.action.give"] }).last();

const heartCount = (page: import("@playwright/test").Page) =>
  page.getByTestId("heart-count").last();

// The persisted total is unknown; wait for the streamed snapshot, not an absolute value.
const readTotal = async (
  page: import("@playwright/test").Page,
): Promise<number> => {
  await expect
    .poll(async () => (await heartCount(page).textContent()) ?? "", {
      timeout: 5000,
    })
    .toMatch(/\d/);
  const text = (await heartCount(page).textContent()) ?? "";
  return Number(text.replace(/,/g, ""));
};

const clickedHeart = (page: import("@playwright/test").Page) =>
  page.waitForResponse(
    (response) =>
      response.url().includes("/api/hearts") &&
      response.request().method() === "POST",
  );

test("toggles the heart with a durable session across reloads", async ({
  page,
}) => {
  await page.goto("/");
  // The counter EventSource marks hydration; earlier clicks hit markup without handlers.
  await page.waitForRequest(
    (request) => request.url().includes("/api/counter"),
    { timeout: 10_000 },
  );
  const before = await readTotal(page);
  await expect(heartButton(page)).toHaveAttribute("aria-pressed", "false");

  const give = clickedHeart(page);
  await heartButton(page).click();
  expect((await give).status()).toBe(200);
  await expect(heartButton(page)).toHaveAttribute("aria-pressed", "true");
  await expect(heartCount(page)).toHaveText(
    (before + 1).toLocaleString("en-US"),
  );

  // The first click minted the session; reload proves server-side pressed and counted state.
  await page.reload();
  await expect(heartButton(page)).toHaveAttribute("aria-pressed", "true");
  expect(await readTotal(page)).toBe(before + 1);

  const take = clickedHeart(page);
  await heartButton(page).click();
  expect((await take).status()).toBe(200);
  await expect(heartButton(page)).toHaveAttribute("aria-pressed", "false");
  await expect(heartCount(page)).toHaveText(before.toLocaleString("en-US"));

  await page.reload();
  await expect(heartButton(page)).toHaveAttribute("aria-pressed", "false");
  expect(await readTotal(page)).toBe(before);
});

test("loads the footer heart without any heart endpoint request", async ({
  page,
}) => {
  const heartRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/hearts")) {
      heartRequests.push(request.url());
    }
  });
  await page.goto("/");
  await readTotal(page);
  await page.waitForTimeout(500);
  expect(heartRequests).toEqual([]);
});
