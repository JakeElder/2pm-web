import { config } from "./config";
import { AppError, ErrorCode } from "./errors";
import { t } from "./i18n/t";
import { runtimeConfig } from "./runtime-config";
import { render, templates } from "./templates";

type Lane = "mailpace" | "king" | "maileroo";

export class Email {
  static async send(msg: {
    lane: Lane;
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
  ): Promise<void> {
    const html = await render(templates["verification-code"], { code });
    await Email.send({
      lane: runtimeConfig.get("mail-lane"),
      to,
      subject: t("verification-email.subject"),
      html,
      tag,
    });
  }
}
