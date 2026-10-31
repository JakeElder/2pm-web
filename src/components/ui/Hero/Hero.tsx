import type { Messages } from "../../../lib/i18n/messages";
import css from "./Hero.module.css";

export const Hero = ({ copy }: { copy: Messages["hero"] }) => {
  return (
    <section className={css["root"]}>
      <h1 className={css["title"]}>
        <span className={css["line"]}>
          <span className={css["slashes"]}>//</span> {copy.openSource}
        </span>
        <span className={css["line"]}>
          <span className={css["slashes"]}>//</span> {copy.nonToxic}
        </span>
        <span className={css["line"]}>
          <span className={css["slashes"]}>//</span> {copy.mediaPlatform}
        </span>
      </h1>
      <p className={css["description"]}>{copy.signUpUpdates}</p>
    </section>
  );
};
