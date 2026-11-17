import { config } from "./config";
import { AppError, ErrorCode } from "./errors";
import { defaultLocale, type Locale } from "./i18n/messages";
import { OUTBOUND_REQUEST_TIMEOUT_MS } from "./outbound";
import { getSubject, render, templates } from "./templates";

/** Pure transport to infra-mail-producer. `/send` accepts fully rendered HTML
 * plus an optional webhook tag and rejects unknown fields, so the body stays exact. */
export class Email {
  /** Queues a rendered email with the producer.
   * @throws AppError MAILER_POST_FAILED On fetch failure or a non-2xx response. */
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

  /** Renders and sends a six-digit code. The tag correlates this send with
   * delivery webhook events. */
  static async sendVerificationCode(
    to: string,
    code: string,
    tag: string,
    locale: Locale = defaultLocale,
  ): Promise<void> {
    // Verification email supports Thai; every other locale falls back to English.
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
