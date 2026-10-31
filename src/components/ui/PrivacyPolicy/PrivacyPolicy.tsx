import { t } from "../../../lib/i18n/t";
import css from "./PrivacyPolicy.module.css";

const emphasize = (text: string, phrase: string, className: string) => {
  const index = text.indexOf(phrase);
  if (index === -1) {
    return text;
  }

  return (
    <>
      {text.slice(0, index)}
      <span className={className}>{phrase}</span>
      {text.slice(index + phrase.length)}
    </>
  );
};

export const PrivacyPolicy = () => {
  return (
    <section className={css["root"]}>
      <h2 className={css["title"]}>
        <span className={css["slashes"]}>//</span> {t("privacy-policy.title")}
      </h2>
      <div className={css["statements"]}>
        <div className={css["statements-track"]}>
          <p>
            {emphasize(
              t("privacy-policy.data"),
              t("privacy-policy.data-emphasis"),
              css["emphasis"],
            )}
          </p>
          <p>
            {emphasize(
              t("privacy-policy.platform"),
              t("privacy-policy.platform-emphasis"),
              css["emphasis"],
            )}
          </p>
          <p>{t("privacy-policy.local")}</p>
          <p>{t("privacy-policy.code")}</p>
          <p>
            {emphasize(
              t("privacy-policy.rights"),
              t("privacy-policy.rights-emphasis"),
              css["emphasis"],
            )}
          </p>
        </div>
      </div>
    </section>
  );
};
