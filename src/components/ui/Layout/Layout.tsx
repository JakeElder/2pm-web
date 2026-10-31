import type React from "react";

import { Body } from "../Body";
import { Footer } from "../Footer";
import { Header } from "../Header";
import css from "./Layout.module.css";

/*
 * Layout
 */

type LayoutProps = {
  children: React.ReactNode;
  footer?: React.ReactNode;
  header?: React.ReactNode;
};

export const Layout = ({ children, footer, header }: LayoutProps) => {
  return (
    <div className={css["root"]}>
      <Header>{header}</Header>
      <Body>{children}</Body>
      <Footer>{footer}</Footer>
    </div>
  );
};
