import { expect, test } from "@playwright/test";

import messages from "../src/lib/i18n/messages/en.json";

const copy = messages as Record<string, string>;

test("audible playback retries three times before showing an error", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const target = window as typeof window & { __streamPlayAttempts: number };
    target.__streamPlayAttempts = 0;
    HTMLMediaElement.prototype.play = () => {
      target.__streamPlayAttempts += 1;
      return Promise.reject(
        new DOMException("stream unavailable", "NotSupportedError"),
      );
    };
  });

  const streamRequest = page.waitForRequest(
    (request) => new URL(request.url()).pathname === "/jungle",
  );
  await page.goto("/");
  await streamRequest;
  await page
    .getByRole("button", { name: copy["stream-connections.action.play"] })
    .click();

  const error = page.getByTestId("stream-playback-error");
  await expect(error).toHaveText(copy["make-it-loud.error.stream-capacity"]);
  expect(
    await page.evaluate(() => {
      const target = window as typeof window & { __streamPlayAttempts: number };
      return target.__streamPlayAttempts;
    }),
  ).toBe(3);
  await expect(
    page.getByRole("button", { name: copy["stream-connections.action.play"] }),
  ).toBeEnabled();

  const band = page.locator("[data-dot-region='make-it-loud']");
  const titleBox = await band.locator("h2").boundingBox();
  const errorBox = await error.boundingBox();
  const errorIconBox = await error.locator("svg").first().boundingBox();
  const canvasBox = await band.locator("canvas").boundingBox();
  const footerBox = await page.locator("footer").boundingBox();
  expect(errorIconBox?.x).toBe(titleBox?.x);
  expect(
    errorBox &&
      canvasBox &&
      errorBox.y + errorBox.height <= canvasBox.y + canvasBox.height,
  ).toBe(true);
  expect(
    errorBox && footerBox && footerBox.y - (errorBox.y + errorBox.height),
  ).toBe(20);

  await expect(error.locator("svg").first()).toHaveCSS("width", "12px");
  await page
    .getByRole("button", { name: copy["language-selector.action.close"] })
    .click();
  await expect(error).toHaveCount(0);
});
