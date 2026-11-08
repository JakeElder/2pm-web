import { expect, test } from "@playwright/test";

const liveRegion = (page: import("@playwright/test").Page) =>
  page.locator("code[aria-live='polite']");

test("counter stage clips and announces reload increments in the update window", async ({
  page,
}) => {
  await page.goto("/");
  const live = liveRegion(page);
  await expect(live).toHaveAttribute("aria-atomic", "true");
  await expect(live).toHaveCSS("overflow", "hidden");

  // The first span exposes the accessible value once; the visual digit row
  // and all of its transition frames are hidden from assistive technology.
  const accessibleValue = live.locator("span").first();
  const before = ((await accessibleValue.textContent()) ?? "").trim();

  await page.reload();
  // one poll interval (COUNTER_POLL_INTERVAL default 1000ms) plus SSE
  // delivery and transition budget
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
  // Waku's client entry wraps the app in React.StrictMode, whose dev
  // double-mount closes the first EventSource before its async connect
  // task runs, so only the surviving subscription issues a request.
  expect(counterRequests).toHaveLength(1);
});

test("live region exposes one accessible copy of the counter value", async ({
  page,
}) => {
  await page.goto("/");
  const live = liveRegion(page);
  // every direct child of the live region except the accessible value is
  // aria-hidden, so assistive tech announces the value exactly once
  const accessible = live.locator("> span:not([aria-hidden='true'])");
  const visual = live.locator("> [aria-hidden='true']");
  await expect(accessible).toHaveCount(1);
  await expect(visual).toHaveCount(1);
  await expect(accessible).toHaveText(
    ((await visual.first().textContent()) ?? "").trim(),
  );
  await expect(visual.locator("[class*='counter-number']").first()).toHaveCSS(
    "overflow",
    "hidden",
  );
});
