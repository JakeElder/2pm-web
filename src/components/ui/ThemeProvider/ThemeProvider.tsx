import type { ReactNode } from "react";

import css from "./ThemeProvider.module.css";

export type Theme = "dark" | "light";

type Props = {
  children: ReactNode;
  theme?: Theme;
};

const ThemeProvider = ({ children, theme = "light" }: Props) => {
  return <div className={`${css["root"]} ${css[theme]}`}>{children}</div>;
};

export default ThemeProvider;
