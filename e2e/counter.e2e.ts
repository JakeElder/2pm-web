import { expect, test } from "@playwright/test";

const liveRegion = (page: import("@playwright/test").Page) =>
  page.locator("code[aria-live='polite']");

test("counter stage clips and announces reload increments in the update window", async ({
  page,
}) => {
  await page.goto("/");
  const live = liveRegion(page);
  await expect(live).toHaveAttribute("aria-atomic", "true");

  // The first span exposes one accessible value; the animated reel is aria-hidden.
  const accessibleValue = live.locator("span").first();
  const before = ((await accessibleValue.textContent()) ?? "").trim();

  await page.reload();
  // Budget one poll interval plus SSE delivery and the transition animation.
  await expect
    .poll(async () => ((await accessibleValue.textContent()) ?? "").trim(), {
      timeout: 3000,
    })
    .not.toBe(before);
});

test("one counter stream subscription per page load", async ({ page }) => {
  const counterRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/counter")) {
      counterRequests.push(request.url());
    }
  });
  await page.goto("/");
  await page.waitForTimeout(1500);
  // Waku's React.StrictMode dev double-mount closes the first EventSource before
  // its async connect task runs, so only the surviving subscription requests.
  expect(counterRequests).toHaveLength(1);
});

test("live region exposes one accessible copy of the counter value", async ({
  page,
}) => {
  await page.goto("/");
  const live = liveRegion(page);
  // Every other direct child is aria-hidden, so AT announces the value once.
  const accessible = live.locator("> span:not([aria-hidden='true'])");
  const visual = live.locator("> [aria-hidden='true']");
  await expect(accessible).toHaveCount(1);
  await expect(visual).toHaveCount(1);
  await expect(accessible).not.toBeEmpty();
});
