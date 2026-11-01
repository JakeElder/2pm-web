import type { ReactNode } from "react";

import { t } from "../../../lib/i18n/t";
import css from "./StatementSection.module.css";

export const StatementSection = ({
  titleKey,
  children,
  className,
}: {
  titleKey: string;
  children: ReactNode;
  className?: string;
}) => {
  return (
    <section className={[css["root"], className].filter(Boolean).join(" ")}>
      <h2 className={css["title"]}>
        <span className={css["slashes"]}>//</span> {t(titleKey)}
      </h2>
      {children}
    </section>
  );
};
