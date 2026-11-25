import type { ReactNode } from "react";

import css from "./StatementSection.module.css";

export const StatementSection = ({
  title,
  children,
  className,
}: {
  title: ReactNode;
  children: ReactNode;
  className?: string;
}) => {
  return (
    <section className={[css["root"], className].filter(Boolean).join(" ")}>
      <h2 className={css["title"]}>
        <span className={css["slashes"]}>//</span> {title}
      </h2>
      {children}
    </section>
  );
};
