import type { Messages } from "../../../lib/i18n/messages";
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
    <section className={css["root"]}>
      <h2 className={css["title"]}>
        <span className={css["slashes"]}>//</span> {copy.title}
      </h2>
      <div className={css["statements"]}>
        <div className={css["statements-track"]}>
          <p>{emphasize(copy.data, copy.dataEmphasis, css["emphasis"])}</p>
          <p>
            {emphasize(copy.platform, copy.platformEmphasis, css["emphasis"])}
          </p>
          <p>{copy.local}</p>
          <p>{copy.code}</p>
          <p>{emphasize(copy.rights, copy.rightsEmphasis, css["emphasis"])}</p>
        </div>
      </div>
    </section>
  );
};
