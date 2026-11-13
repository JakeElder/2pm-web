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
          <span>{t("privacy-policy.data-current")}</span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>
            {t("privacy-policy.code-current-prefix")}
            <em>{t("privacy-policy.code-current-emphasis")}</em>
            {t("privacy-policy.code-current-suffix")}
          </span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>{t("privacy-policy.decentralised-current")}</span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>{t("privacy-policy.human-first")}</span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>{t("privacy-policy.simple-current")}</span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>{t("privacy-policy.rant-current")}</span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>{t("privacy-policy.free-palestine")}</span>
        </li>
      </ul>
    </StatementSection>
  );
};
