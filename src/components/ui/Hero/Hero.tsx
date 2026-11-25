import type { Messages } from "../../../lib/i18n/messages";
import css from "./Hero.module.css";

export const heroCopy = (catalog: Messages) => ({
  openSource: catalog["hero.open-source"],
  nonToxic: catalog["hero.non-toxic"],
  nonToxicQualifier: catalog["hero.non-toxic-qualifier"],
  socialPlatform: catalog["hero.social-platform"],
  ledeTitle: catalog["hero.lede.title"],
  ledeBody: catalog["hero.lede.body"],
});

export const Hero = ({ copy }: { copy: ReturnType<typeof heroCopy> }) => {
  return (
    <section className={css["root"]}>
      <h1 className={css["title"]}>
        <span className={css["line"]}>
          <span className={css["slashes"]}>//</span> {copy.openSource}
        </span>
        <span className={css["line"]}>
          <span className={css["slashes"]}>//</span> {copy.nonToxic}
          <span className={css["subtle"]}>&nbsp;{copy.nonToxicQualifier}</span>
        </span>
        <span className={css["line"]}>
          <span className={css["slashes"]}>//</span> {copy.socialPlatform}
        </span>
      </h1>
      <p className={css["lede"]}>
        <strong>{copy.ledeTitle}</strong> {copy.ledeBody}
      </p>
    </section>
  );
};
