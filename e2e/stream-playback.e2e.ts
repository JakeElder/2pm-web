import { expect, test } from "@playwright/test";

import messages from "../src/lib/i18n/messages/en.json" with { type: "json" };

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

test("volume drags share one admission across startup and playback", async ({
  page,
}) => {
  let admissions = 0;
  let releaseAdmission!: () => void;
  const admissionGate = new Promise<void>((resolve) => {
    releaseAdmission = resolve;
  });

  await page.addInitScript(() => {
    const target = window as typeof window & {
      __resolveStreamPlay?: () => void;
    };
    HTMLMediaElement.prototype.play = () =>
      new Promise<void>((resolve) => {
        target.__resolveStreamPlay = resolve;
      });
  });
  await page.route("**/api/stream-slot", async (route) => {
    admissions += 1;
    if (admissions === 1) {
      await admissionGate;
    }
    await route.fulfill({ json: { url: "http://stream.test" } });
  });
  await page.route(/\/(?:jungle|classical)(?:\?|$)/, (route) =>
    route.fulfill({
      contentType: "audio/mpeg",
      headers: { "access-control-allow-origin": "*" },
      body: "",
    }),
  );
  await page.goto("/");

  const slider = page.locator("[data-dot-volume]");
  const toggle = page.getByTestId("stream-playback-toggle");
  await slider.scrollIntoViewIfNeeded();
  const box = await slider.boundingBox();
  if (!box) {
    throw new Error("volume slider has no layout");
  }
  const y = box.y + box.height / 2;
  const dragTo = async (fraction: number) => {
    await page.mouse.move(box.x + box.width * fraction, y, { steps: 4 });
  };

  const firstAdmission = page.waitForRequest(
    (request) => new URL(request.url()).pathname === "/api/stream-slot",
  );
  await page.mouse.move(box.x + 2, y);
  await page.mouse.down();
  await firstAdmission;
  await dragTo(0.4);
  await dragTo(0.8);
  await page.mouse.up();
  try {
    expect(admissions).toBe(1);
  } finally {
    releaseAdmission();
  }

  await expect(toggle).toHaveAttribute("aria-busy", "true");
  await page.mouse.move(box.x + box.width * 0.8, y);
  await page.mouse.down();
  await dragTo(0.2);
  await page.mouse.up();
  expect(admissions).toBe(1);

  await page.evaluate(() => {
    const target = window as typeof window & {
      __resolveStreamPlay?: () => void;
    };
    target.__resolveStreamPlay?.();
  });
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await page.mouse.move(box.x + box.width * 0.2, y);
  await page.mouse.down();
  await dragTo(0.6);
  await page.mouse.up();
  expect(admissions).toBe(1);
});
