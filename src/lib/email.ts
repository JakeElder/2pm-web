import { config } from "./config";
import { render, templates } from "./templates";

type Lane = "mailpace" | "king";

/**
 * Pure transport to the infra-mail-producer.
 *
 * /send accepts only fully rendered html and rejects unknown fields, so
 * the body is exactly lane/to/subject/html.
 */
export class Email {
  /**
   * Queues a rendered email with the producer.
   *
   * @throws on a non-2xx from the producer
   */
  static async send(msg: {
    lane: Lane;
    to: string;
    subject: string;
    html: string;
  }): Promise<void> {
    const res = await fetch(`${config.MAILER_URL}/send`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${config.MAILER_TOKEN}`,
      },
      body: JSON.stringify(msg),
    });
    if (!res.ok) {
      throw new Error(`mailer send: HTTP ${res.status}`);
    }
  }

  /**
   * Renders and sends the 6-digit verification code email.
   *
   * The lane is fixed "king" pending the A/B placement decision.
   */
  static async sendVerificationCode(to: string, code: string): Promise<void> {
    const html = await render(templates["verification-code"], { code });
    await Email.send({
      lane: "king",
      to,
      subject: "Your 2pm verification code",
      html,
    });
  }
}
