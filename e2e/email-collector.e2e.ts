import { createServer } from "node:http";
import { expect, test } from "@playwright/test";
import { EMAIL_EVENTS_PORT, PRODUCER_PORT } from "./constants";

test("email submission shows sending then sent", async ({ page, request }) => {
  const deliveryToken = process.env.EMAIL_EVENTS_BEARER_AUTH_TOKEN;
  if (!deliveryToken) {
    throw new Error("EMAIL_EVENTS_BEARER_AUTH_TOKEN is required");
  }

  let releaseProducer!: () => void;
  const producerGate = new Promise<void>((resolve) => {
    releaseProducer = resolve;
  });
  let captureProducer!: (body: { tag: unknown }) => void;
  const producerRequest = new Promise<{ tag: unknown }>((resolve) => {
    captureProducer = resolve;
  });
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
        captureProducer(JSON.parse(body) as { tag: unknown });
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
    await page.getByTestId("email-address").fill("jake@example.com");

    const submissionResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/emails" &&
        response.request().method() === "POST",
    );
    const eventsResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/email-events" &&
        response.request().method() === "GET",
    );
    const submit = page.getByTestId("email-submit");
    await submit.click();

    const collector = page.getByTestId("email-collector");
    await expect(collector).toBeVisible();
    await expect(collector).toHaveAttribute("data-state", "sending");
    await expect(submit).toBeDisabled();

    const { tag } = await producerRequest;
    expect(tag).toMatch(/^2pm-web:verification:[0-9a-f-]{36}$/);
    if (typeof tag !== "string") {
      throw new Error("Producer request did not include a correlation tag");
    }

    releaseProducer();
    expect((await submissionResponse).status()).toBe(202);
    expect((await eventsResponse).status()).toBe(200);

    const delivered = await request.post(
      `http://127.0.0.1:${EMAIL_EVENTS_PORT}/api/email-events`,
      {
        headers: { authorization: `Bearer ${deliveryToken}` },
        data: { tag, event: "sent", at: new Date().toISOString() },
      },
    );
    expect(delivered.status()).toBe(204);

    await expect(collector).toBeVisible();
    await expect(collector).toHaveAttribute("data-state", "sent");
  } finally {
    releaseProducer();
    producer.closeAllConnections();
    await new Promise<void>((resolve, reject) => {
      producer.close((err) => (err ? reject(err) : resolve()));
    });
  }
});
