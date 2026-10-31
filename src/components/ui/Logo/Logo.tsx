import css from "./Logo.module.css";

/*
 * Logo
 */

export const Logo = () => {
  return (
    <span className={css["root"]}>
      <span className={css["bracket"]}>[</span> 2pm{" "}
      <span className={css["bracket"]}>]</span>
    </span>
  );
};
