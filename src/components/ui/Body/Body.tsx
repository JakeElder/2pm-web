import type React from "react";

import css from "./Body.module.css";

/*
 * Body
 */

type BodyProps = {
  children: React.ReactNode;
};

export const Body = ({ children }: BodyProps) => {
  return <main className={css["root"]}>{children}</main>;
};
