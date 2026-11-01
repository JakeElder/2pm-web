import { ArrowRight } from "pixelarticons/react";

import type { Messages } from "../../../lib/i18n/messages";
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

export const PrivacyPolicy = ({ copy }: { copy: Messages["privacy"] }) => {
  return (
    <StatementSection title={copy.title} className={css["root"]}>
      <ul>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>{emphasize(copy.data, copy.dataEmphasis, css["emphasis"])}</span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>
            {emphasize(copy.platform, copy.platformEmphasis, css["emphasis"])}
          </span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>{copy.local}</span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>{copy.code}</span>
        </li>
        {/* <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>
            {emphasize(copy.rights, copy.rightsEmphasis, css["emphasis"])}
          </span>
        </li> */}
      </ul>
    </StatementSection>
  );
};
