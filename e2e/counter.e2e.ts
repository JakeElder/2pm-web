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
  // and its reel strips are hidden from assistive technology.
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
  // The reel repeats every glyph three times, so the sizer cells and commas
  // are the visual row's single readable copy of the value. One evaluate
  // reads both texts from the same committed render.
  const snapshot = await page.evaluate(() => {
    const live = document.querySelector("code[aria-live='polite']");
    const accessible = live?.querySelector(
      ":scope > span:not([aria-hidden='true'])",
    );
    const readable = live?.querySelectorAll(
      "[class*='counter-digit-sizer'], [class*='counter-comma']",
    );
    return {
      accessible: accessible?.textContent ?? "",
      readable: Array.from(readable ?? [])
        .map((el) => el.textContent)
        .join(""),
    };
  });
  expect(snapshot.readable).toBe(snapshot.accessible);
  await expect(visual.locator("[class*='counter-number']").first()).toHaveCSS(
    "overflow",
    "hidden",
  );
  // each digit box holds one static strip of three 0-9 cycles whose row
  // height matches COUNTER_REEL_ROW_HEIGHT (the JS/CSS sync contract)
  const rows = visual
    .locator("[class*='counter-number']")
    .first()
    .locator("[class*='counter-reel-digit']");
  await expect(rows).toHaveCount(30);
  await expect(rows.first()).toHaveCSS("height", "36px");
});
