import { createServer } from "node:http";

import { expect, test } from "@playwright/test";

import messages from "../src/lib/i18n/messages/en.json" with { type: "json" };
import { VERIFICATION_MAX_ATTEMPTS } from "../src/lib/schemas";
import { EMAIL_EVENTS_PORT, PRODUCER_PORT } from "./constants";

const copy = messages as Record<string, string>;

test("email delivery, attempt locking, and code recovery survive refreshes", async ({
  page,
  request,
}) => {
  const deliveryToken = process.env.EMAIL_EVENTS_BEARER_AUTH_TOKEN;
  if (!deliveryToken) {
    throw new Error("EMAIL_EVENTS_BEARER_AUTH_TOKEN is required");
  }

  let releaseProducer!: () => void;
  const producerGate = new Promise<void>((resolve) => {
    releaseProducer = resolve;
  });
  let releaseVerification!: () => void;
  const verificationGate = new Promise<void>((resolve) => {
    releaseVerification = resolve;
  });
  let captureProducer!: (body: { tag: unknown; html: unknown }) => void;
  const producerRequest = new Promise<{ tag: unknown; html: unknown }>(
    (resolve) => {
      captureProducer = resolve;
    },
  );
  let captureSecondProducer!: (body: { tag: unknown; html: unknown }) => void;
  const secondProducerRequest = new Promise<{ tag: unknown; html: unknown }>(
    (resolve) => {
      captureSecondProducer = resolve;
    },
  );
  let producerRequestCount = 0;
  const producer = createServer((req, res) => {
    if (req.method !== "POST" || req.url !== "/send") {
      res.writeHead(404).end();
      return;
    }
    let body = "";
    req.setEncoding("utf8");
    req.on("data", (chunk: string) => {
      body += chunk;
    });
    req.on("end", () => {
      try {
        const payload = JSON.parse(body) as { tag: unknown; html: unknown };
        if (producerRequestCount === 0) {
          captureProducer(payload);
        } else {
          captureSecondProducer(payload);
        }
        producerRequestCount += 1;
      } catch {
        res.writeHead(400).end();
        return;
      }
      void producerGate.then(() => {
        res.writeHead(202).end();
      });
    });
  });
  await new Promise<void>((resolve, reject) => {
    producer.once("error", reject);
    producer.listen(PRODUCER_PORT, "127.0.0.1", () => {
      producer.off("error", reject);
      resolve();
    });
  });

  try {
    const runtimeConfigResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/runtime-config" &&
        response.request().method() === "GET",
    );
    await page.goto("/");
    expect((await runtimeConfigResponse).status()).toBe(200);
    await page.getByTestId("email-address").last().fill("jake@example.com");

    const submissionResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/email-addresses" &&
        response.request().method() === "POST",
    );
    const eventsResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/email-events" &&
        response.request().method() === "GET",
    );
    const submit = page.getByTestId("email-submit").last();
    await submit.click();

    const collector = page.getByTestId("email-collector").last();
    await expect(collector).toBeVisible();
    await expect(collector).toHaveAttribute("data-state", "sending");
    await expect(submit).toBeDisabled();
    await expect(page.getByTestId("email-address").last()).toBeDisabled();
    await expect(page.getByTestId("email-status").last()).toHaveText(
      copy["email-form.status.sending"],
    );

    const { tag, html } = await producerRequest;
    expect(tag).toMatch(/^2pm-web:verification:[0-9a-f-]{36}$/);
    if (typeof tag !== "string") {
      throw new Error("Producer request did not include a correlation tag");
    }
    if (typeof html !== "string") {
      throw new Error("Producer request did not include the rendered email");
    }
    releaseProducer();
    expect((await submissionResponse).status()).toBe(202);
    expect((await eventsResponse).status()).toBe(200);
    const code = html.match(/aria-label="Verification code ([0-9]{6})"/)?.[1];
    if (!code) {
      throw new Error("Rendered email did not include a code");
    }

    await expect(collector).toHaveAttribute("data-state", "sent");
    await expect(page.getByTestId("email-status").last()).toHaveText(
      copy["email-form.status.sent"],
    );
    await expect(page.getByTestId("verification-code").last()).toBeVisible();

    await page.reload();
    await expect(collector).toHaveAttribute("data-state", "sent");
    await expect(page.getByTestId("email-address").last()).toBeDisabled();
    await expect(page.getByTestId("email-address").last()).toHaveValue(
      "jake@example.com",
    );
    await expect(submit).toBeDisabled();
    await expect(page.getByTestId("email-status").last()).toHaveText(
      copy["email-form.status.sent"],
    );
    await expect(page.getByTestId("verification-code").last()).toBeVisible();

    const delivered = await request.post(
      `http://127.0.0.1:${EMAIL_EVENTS_PORT}/api/email-events`,
      {
        headers: { authorization: `Bearer ${deliveryToken}` },
        data: { tag, event: "sent", at: new Date().toISOString() },
      },
    );
    expect(delivered.status()).toBe(204);

    await expect(collector).toBeVisible();
    await expect(collector).toHaveAttribute("data-state", "delivered");
    await expect(page.getByTestId("email-status").last()).toHaveText(
      copy["email-form.status.delivered"],
    );
    await expect(page.getByTestId("verification-code").last()).toBeVisible();

    await page.reload();
    await expect(collector).toHaveAttribute("data-state", "delivered");
    await expect(page.getByTestId("email-address").last()).toHaveValue(
      "jake@example.com",
    );
    await expect(page.getByTestId("verification-code").last()).toBeVisible();

    await page.route("**/email-addresses/verify", async (route) => {
      await verificationGate;
      await route.continue();
    });
    const codeInput = page.getByTestId("verification-code").last();
    const codeSubmit = page.getByTestId("verification-submit").last();
    const verificationStatus = page.getByTestId("verification-status").last();
    await codeSubmit.click();
    await expect(page.getByTestId("verification-error").last()).toBeVisible();
    await page
      .getByRole("button", {
        name: copy["language-selector.action.close"],
      })
      .last()
      .click();
    const incorrect = code === "000000" ? "000001" : "000000";
    await codeInput.fill(incorrect);
    await codeSubmit.click();
    await expect(verificationStatus).toHaveText(
      copy["verification-form.status.checking"],
    );
    await expect(codeInput).toBeDisabled();
    await expect(codeSubmit).toBeDisabled();
    releaseVerification();
    await expect(verificationStatus).toHaveText(
      copy["verification-form.status.incorrect"],
    );
    await expect(codeInput).toBeEnabled();
    await expect(codeSubmit).toBeEnabled();
    await page.unroute("**/email-addresses/verify");

    await page.reload();
    await expect(collector).toHaveAttribute("data-verification-state", "idle");
    await expect(verificationStatus).toHaveCount(0);
    await expect(codeInput).toBeEnabled();

    for (let attempt = 1; attempt < VERIFICATION_MAX_ATTEMPTS; attempt++) {
      const verificationResponse = page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === "/email-addresses/verify" &&
          response.request().method() === "POST",
      );
      await codeInput.fill(incorrect);
      await codeSubmit.click();
      expect((await verificationResponse).status()).toBe(200);
      await expect(verificationStatus).toHaveText(
        attempt === VERIFICATION_MAX_ATTEMPTS - 1
          ? copy["verification-form.status.locked"]
          : copy["verification-form.status.incorrect"],
      );
    }
    const newCode = page.getByTestId("verification-new-code").last();
    await expect(newCode).toBeVisible();
    await expect(codeInput).toBeDisabled();
    await expect(codeSubmit).toBeDisabled();

    await page.reload();
    await expect(verificationStatus).toHaveText(
      copy["verification-form.status.locked"],
    );
    await expect(newCode).toBeVisible();

    const newSubmissionResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/email-addresses" &&
        response.request().method() === "POST",
    );
    await newCode.click();
    expect((await newSubmissionResponse).status()).toBe(202);
    const second = await secondProducerRequest;
    if (typeof second.html !== "string") {
      throw new Error("Producer request did not include the recovery email");
    }
    const recoveredCode = second.html.match(
      /aria-label="Verification code ([0-9]{6})"/,
    )?.[1];
    if (!recoveredCode) {
      throw new Error("Recovery email did not include a code");
    }
    await expect(collector).toHaveAttribute("data-state", "sent");
    await expect(codeInput).toBeEnabled();

    await codeInput.fill(recoveredCode);
    await codeSubmit.click();
    await expect(page.getByTestId("email-address").last()).toBeVisible();
    await expect(page.getByTestId("email-status")).toHaveCount(0);
    await expect(page.getByTestId("verification-verified").last()).toHaveText(
      copy["email-collector.status.email-address-verified"],
    );
    await expect(codeInput).toHaveCount(0);

    await page.reload();
    await expect(page.getByTestId("email-address").last()).toBeVisible();
    await expect(page.getByTestId("email-status")).toHaveCount(0);
    await expect(page.getByTestId("verification-verified").last()).toHaveText(
      copy["email-collector.status.email-address-verified"],
    );
    await expect(codeInput).toHaveCount(0);
  } finally {
    releaseProducer();
    releaseVerification();
    producer.closeAllConnections();
    await new Promise<void>((resolve, reject) => {
      producer.close((err) => (err ? reject(err) : resolve()));
    });
  }
});
