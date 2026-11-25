import "../globals.css";

import type { ReactNode } from "react";

import { DotCanvas } from "../components/client/DotCanvas";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <DotCanvas />
      {children}
    </>
  );
}
