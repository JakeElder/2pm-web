import { config } from "./config";
import { AppError, ErrorCode } from "./errors";
import { render, templates } from "./templates";
import { injectTrace } from "./trace";

type Lane = "mailpace" | "king";

/**
 * Pure transport to the infra-mail-producer.
 *
 * /send accepts only fully rendered html plus an optional webhook
 * correlation tag, and rejects unknown fields, so the body is exactly
 * lane/to/subject/html(/tag).
 */
export class Email {
  /**
   * Queues a rendered email with the producer.
   *
   * @throws AppError MAILER_POST_FAILED - on a fetch failure or non-2xx,
   *   with the configured mailer url in context
   */
  static async send(msg: {
    lane: Lane;
    to: string;
    subject: string;
    html: string;
    tag?: string;
  }): Promise<void> {
    const url = `${config.MAILER_URL}/send`;
    let res: Response;
    try {
      const headers = {
        "content-type": "application/json",
        authorization: `Bearer ${config.MAILER_TOKEN}`,
      };
      // traceparent rides to the producer; it extracts and continues the trace
      injectTrace(headers);
      res = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(msg),
      });
    } catch (err) {
      throw new AppError(ErrorCode.MAILER_POST_FAILED, {
        url,
        cause: String(err),
      });
    }
    if (!res.ok) {
      throw new AppError(ErrorCode.MAILER_POST_FAILED, {
        url,
        status: res.status,
      });
    }
  }

  /**
   * Renders and sends the 6-digit verification code email.
   *
   * The lane is fixed "mailpace": the only lane whose delivery webhooks
   * feed the status lifecycle. The tag correlates this send with those
   * webhook events.
   */
  static async sendVerificationCode(
    to: string,
    code: string,
    tag: string,
  ): Promise<void> {
    const html = await render(templates["verification-code"], { code });
    await Email.send({
      lane: "mailpace",
      to,
      subject: "Your 2pm verification code",
      html,
      tag,
    });
  }
}
