import { ArrowRight } from "pixelarticons/react";

import { t } from "../../../lib/i18n/t";
import { StatementSection } from "../StatementSection";
import css from "./PrivacyPolicy.module.css";

export const PrivacyPolicy = () => {
  return (
    <StatementSection titleKey="privacy-policy.ideals" className={css["root"]}>
      <ul>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>
            {t("privacy-policy.data-prefix")}
            <em>{t("privacy-policy.data-emphasis")}</em>
            {t("privacy-policy.data-body")}
          </span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>{t("privacy-policy.platform-current")}</span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>
            {t("privacy-policy.algorithms-prefix")}
            <em>{t("privacy-policy.algorithms-emphasis")}</em>
            {t("privacy-policy.algorithms-body")}
          </span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>
            {t("privacy-policy.code-prefix")}
            <em>{t("privacy-policy.code-emphasis")}</em>
            {t("privacy-policy.code-body")}
          </span>
        </li>
      </ul>
    </StatementSection>
  );
};
