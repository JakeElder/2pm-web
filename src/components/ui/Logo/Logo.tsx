import css from "./Logo.module.css";

/*
 * Logo
 */

export const Logo = ({ small = false }: { small?: boolean }) => {
  return (
    <span className={css["root"]} data-small={small || undefined}>
      <span className={css["bracket"]}>[</span> 2pm{" "}
      <span className={css["bracket"]}>]</span>
    </span>
  );
};
