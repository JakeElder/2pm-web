import css from "./Hero.module.css";

export const Hero = () => {
  return (
    <section className={css["root"]}>
      <h1 className={css["title"]}>
        <span className={css["line"]}>
          <span className={css["slashes"]}>//</span> open source
        </span>
        <span className={css["line"]}>
          <span className={css["slashes"]}>//</span> non toxic
          <span className={css["subtle"]}>&nbsp; ( ish )</span>
        </span>
        <span className={css["line"]}>
          <span className={css["slashes"]}>//</span> media platform
        </span>
      </h1>
      <p className={css["lede"]}>
        <strong>wtaf is going on with big tech.</strong> it looks they're going
        through some stuff.. we can build better
      </p>
      <p className={css["description"]}>&raquo; sign up to receive updates</p>
    </section>
  );
};
