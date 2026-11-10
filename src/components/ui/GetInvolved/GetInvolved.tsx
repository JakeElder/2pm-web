import type { ReactNode } from "react";

import css from "./GetInvolved.module.css";

export { Donate } from "./GetInvolvedDonate";
export {
  Body,
  Counter,
  CopyButton,
  Header,
  Heading,
  Icon,
  InlineIcon,
  Link,
  Muted,
  Section,
  Separator,
  UrlSlashes,
} from "./GetInvolvedSection";

export const Root = ({ children }: { children: ReactNode }) => (
  <section className={css["container"]}>
    <h2 className={css["title"]}>
      <span className={css["title-content"]}>
        <span className={css["slashes"]}>//</span> get involved
      </span>
      <span className={css["title-background"]} aria-hidden="true" />
    </h2>
    <div className={css["root"]}>
      <div className={css["sections"]}>{children}</div>
    </div>
  </section>
);
