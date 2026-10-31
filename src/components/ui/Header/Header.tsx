import type React from "react";

import css from "./Header.module.css";

/*
 * Header
 */

type HeaderProps = {
  children: React.ReactNode;
};

export const Header = ({ children }: HeaderProps) => {
  return <header className={css["root"]}>{children}</header>;
};
