import { ArrowRight } from "pixelarticons/react";

import type { Messages } from "../../../lib/i18n/messages";
import { StatementSection } from "../StatementSection";
import css from "./PrivacyPolicy.module.css";

export const privacyPolicyCopy = (catalog: Messages) => ({
  title: catalog["privacy-policy.ideals"],
  dataCurrent: catalog["privacy-policy.data"],
  codeCurrentPrefix: catalog["privacy-policy.code-prefix"],
  codeCurrentEmphasis: catalog["privacy-policy.code-emphasis"],
  codeCurrentSuffix: catalog["privacy-policy.code-suffix"],
  decentralisedCurrent: catalog["privacy-policy.decentralised"],
  humanFirst: catalog["privacy-policy.human-first"],
  simpleCurrent: catalog["privacy-policy.simple"],
  rantCurrent: catalog["privacy-policy.rant"],
  freePalestine: catalog["privacy-policy.free-palestine"],
});

export const PrivacyPolicy = ({
  copy,
}: {
  copy: ReturnType<typeof privacyPolicyCopy>;
}) => {
  return (
    <StatementSection title={copy.title} className={css["root"]}>
      <ul>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>{copy.dataCurrent}</span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>
            {copy.codeCurrentPrefix}
            <em>{copy.codeCurrentEmphasis}</em>
            {copy.codeCurrentSuffix}
          </span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>{copy.decentralisedCurrent}</span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>{copy.humanFirst}</span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>{copy.simpleCurrent}</span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>{copy.rantCurrent}</span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>{copy.freePalestine}</span>
        </li>
      </ul>
    </StatementSection>
  );
};
