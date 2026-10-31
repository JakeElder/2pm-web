import "../globals.css";

import type { ReactNode } from "react";

import ThemeProvider from "../components/ui/ThemeProvider";

export default function RootLayout({ children }: { children: ReactNode }) {
  return <ThemeProvider>{children}</ThemeProvider>;
}
