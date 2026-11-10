import "../globals.css";

import type { ReactNode } from "react";

import { DotCanvas } from "../components/client/DotCanvas";
import ThemeProvider from "../components/ui/ThemeProvider";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <DotCanvas />
      {children}
    </ThemeProvider>
  );
}
