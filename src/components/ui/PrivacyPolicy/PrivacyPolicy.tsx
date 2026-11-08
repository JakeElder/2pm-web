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
            human first - ai has no business creating art. doesn't even have
            hands or whatever
          </span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>
            simple. it would be nice if we had a place to share photos, music
            etc without being drowned in metaslop
          </span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>
            bla bla bla. let's get our data away from private equity nonces
          </span>
        </li>
        <li>---</li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>
            counter social platforms are supposed to help connect with familes
            and friends, not funnel data in to big corporations and align people
          </span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>
            anyone else tied of being bullied in to serfdom by big corp / gov.
            they need to start acting right and remember who they work for
          </span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>play 2pm</span>
        </li>
        <li>
          <ArrowRight className={css["bullet"]} aria-hidden="true" />
          <span>to the people that make humanity human</span>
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
