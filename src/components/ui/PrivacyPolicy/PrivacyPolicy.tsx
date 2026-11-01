import { ArrowRight } from "pixelarticons/react";

import { t } from "../../../lib/i18n/t";
import { StatementSection } from "../StatementSection";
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
    <StatementSection titleKey="privacy-policy.title" className={css["root"]}>
      <ul>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>
            {emphasize(
              t("privacy-policy.data"),
              t("privacy-policy.data-emphasis"),
              css["emphasis"],
            )}
          </span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>
            {emphasize(
              t("privacy-policy.platform"),
              t("privacy-policy.platform-emphasis"),
              css["emphasis"],
            )}
          </span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>{t("privacy-policy.local")}</span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>{t("privacy-policy.code")}</span>
        </li>
      </ul>
    </StatementSection>
  );
};
