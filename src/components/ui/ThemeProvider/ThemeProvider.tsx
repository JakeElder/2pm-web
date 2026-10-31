import type { ReactNode } from "react";

import css from "./ThemeProvider.module.css";

export type Theme = "dark" | "light";

type Props = {
  children: ReactNode;
  theme?: Theme;
};

const ThemeProvider = ({ children, theme }: Props) => {
  const className = theme
    ? `${css["root"]} ${css[theme]}`
    : css["root"];

  return <div className={className}>{children}</div>;
};

export default ThemeProvider;
