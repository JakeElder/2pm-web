import type React from "react";

import css from "./Layout.module.css";

/*
 * Layout
 */

type LayoutProps = {
  children: React.ReactNode;
};

export const Layout = ({ children }: LayoutProps) => {
  return <div className={css["root"]}>{children}</div>;
};
