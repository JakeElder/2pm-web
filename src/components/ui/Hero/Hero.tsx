import { MagicEdit } from "pixelarticons/react";

import { t } from "../../../lib/i18n/t";
import css from "./Hero.module.css";

export const Hero = () => {
  return (
    <section className={css["root"]}>
      <h1 className={css["title"]}>
        <span className={css["line"]}>
          <span className={css["slashes"]}>//</span> {t("hero.open-source")}
        </span>
        <span className={css["line"]}>
          <span className={css["slashes"]}>//</span> {t("hero.non-toxic")}
          <span className={css["subtle"]}>
            &nbsp;{t("hero.non-toxic-qualifier")}
          </span>
        </span>
        <span className={css["line"]}>
          <span className={css["slashes"]}>//</span> {t("hero.media-platform")}
        </span>
      </h1>
      <p className={css["lede"]}>
        <strong>{t("hero.lede.title")}</strong> {t("hero.lede.prefix")}
        <em>{t("hero.lede.emphasis")}</em>
        {t("hero.lede.suffix")}
      </p>
      <p className={css["description"]}>{t("hero.sign-up-connect")}</p>
    </section>
  );
};
