import { Logo } from "../Logo";
import css from "./Maintenance.module.css";

export const Maintenance = () => (
  <main className={css["root"]} data-testid="maintenance">
    <Logo className={css["wordmark"]} />
  </main>
);
