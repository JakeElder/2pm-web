import type React from "react";

// import { BodyBackground } from "../BodyBackground";
import css from "./Body.module.css";

type BodyProps = {
  children: React.ReactNode;
};

export const Body = ({ children }: BodyProps) => {
  return (
    <main className={css["root"]}>
      {/* <BodyBackground /> */}
      <div className={css["content"]}>{children}</div>
    </main>
  );
};
