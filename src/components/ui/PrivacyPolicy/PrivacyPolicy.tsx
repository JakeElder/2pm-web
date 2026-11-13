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
            i have no interest in collecting personal data. the bean counting
            data collectors need to get a hobby
          </span>
        </li>
        {/* <li> */}
        {/*   <ArrowRight className={css["bullet"]} aria-hidden="true" /> */}
        {/*   <span> */}
        {/*     it's unlikely i'll run a full platform. decentralised platforms */}
        {/*     better */}
        {/*   </span> */}
        {/* </li> */}
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>
            all <em>2pm code and infra</em> should be simple enough for people
            to build their own communites and learn coding
          </span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>
            decentralised. i don't want to run a huge platform. other shit to do
          </span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>
            human first - ai has no business creating art. doesn't even have
            hands or whatever
          </span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>
            simple. it would be nice if we had places to share photos, music etc
            without being drowned in metaslop
          </span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>
            bla bla bla. let's get our data away from private equity psychopaths
          </span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>free Palestine.</span>
        </li>
      </ul>
    </StatementSection>
  );
};
