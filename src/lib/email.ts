import { config } from "./config";
import { AppError, ErrorCode } from "./errors";
import { defaultLocale, type Locale } from "./i18n/messages";
import { OUTBOUND_REQUEST_TIMEOUT_MS } from "./outbound";
import { getSubject, render, templates } from "./templates";

export class Email {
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
