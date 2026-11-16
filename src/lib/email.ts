import { config } from "./config";
import { AppError, ErrorCode } from "./errors";
import { defaultLocale, type Locale } from "./i18n/messages";
import { OUTBOUND_REQUEST_TIMEOUT_MS } from "./outbound";
import { getSubject, render, templates } from "./templates";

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
    to: string;
    subject: string;
    html: string;
    tag?: string;
  }): Promise<void> {
    const url = `${config.MAIL_PRODUCER_URL}/send`;
    let res: Response;
    try {
      const headers = {
        "content-type": "application/json",
        authorization: `Bearer ${config.MAIL_PRODUCER_BEARER_AUTH_TOKEN}`,
      };
      res = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(msg),
        signal: AbortSignal.timeout(OUTBOUND_REQUEST_TIMEOUT_MS),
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
   * The tag correlates this send with its delivery webhook events.
   */
  static async sendVerificationCode(
    to: string,
    code: string,
    tag: string,
    locale: Locale = defaultLocale,
  ): Promise<void> {
    const templateLocale = locale === "th" ? "th" : "en";
    const html = await render(templates["verification-code"], {
      code,
      locale: templateLocale,
    });
    await Email.send({
      to,
      subject: getSubject("verification-code", templateLocale),
      html,
      tag,
    });
  }
}
