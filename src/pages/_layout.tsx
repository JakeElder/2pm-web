import "../globals.css";

import type { ReactNode } from "react";

import { DotCanvas } from "../components/client/DotCanvas";
import { GlobalErrorBoundary } from "../components/client/GlobalErrorBoundary";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <GlobalErrorBoundary>
      <DotCanvas />
      {children}
    </GlobalErrorBoundary>
  );
}
