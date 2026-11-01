import { ArrowRight } from "pixelarticons/react";

import { StatementSection } from "../StatementSection";
import css from "./PrivacyPolicy.module.css";

export const PrivacyPolicy = () => {
  return (
    <StatementSection title="ideals" className={css["root"]}>
      <ul>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>
            i have <em>no interest</em> in collecting data. decentralised
            platforms where people can keep in touch with their frends and
            families better
          </span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>i do not want to run a huge platform myself</span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>
            i think <em>all algorithms</em> that influence behaviour should be
            transparent as a basic human right
          </span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>
            i would like the <em>code and infra</em> to be accessible to others,
            simple enough for people to build their own communites and learn
            coding
          </span>
        </li>
        {/* <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>
            I think you should have the right to privacy and know what algos
            are doing to you
          </span>
        </li> */}
      </ul>
    </StatementSection>
  );
};
