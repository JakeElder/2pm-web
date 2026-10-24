import { config } from "./config";
import { t } from "./i18n/t";
import { render, templates } from "./templates";

type Lane = "mailpace" | "king";

export class Email {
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

  static async sendVerificationCode(to: string, code: string): Promise<void> {
    const html = await render(templates["verification-code"], { code });
    await Email.send({
      lane: "king",
      to,
      subject: t("verification-email.subject"),
      html,
    });
  }
}
