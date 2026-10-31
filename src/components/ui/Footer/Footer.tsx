import type React from "react";

import css from "./Footer.module.css";

type FooterProps = {
  children: React.ReactNode;
};

export const Footer = ({ children }: FooterProps) => {
  return <footer className={css["root"]}>{children}</footer>;
};
