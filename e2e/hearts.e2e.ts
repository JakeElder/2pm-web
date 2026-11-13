import { expect, test } from "@playwright/test";

// The streamed snapshot lands in a hidden container before React swaps the
// suspended fallback, so both instances exist briefly; the resolved one is
// always last in DOM order.
const heartButton = (page: import("@playwright/test").Page) =>
  page.getByRole("button", { name: "give a heart" }).last();

const heartCount = (page: import("@playwright/test").Page) =>
  page.getByTestId("heart-count").last();

// The persisted local total is unknown at start; wait for the streamed
// snapshot instead of asserting absolute values.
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
  // the counter EventSource opens only after client hydration; clicking
  // earlier lands on markup without handlers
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

  // the first click minted the session; the reload proves the pressed
  // state and the counted heart survive it server-side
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
