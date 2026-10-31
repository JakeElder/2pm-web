---
to: src/components/ui/<%= h.changeCase.pascal(name) %>/<%= h.changeCase.pascal(name) %>.tsx
---
import type React from "react";

import css from "./<%= h.changeCase.pascal(name) %>.module.css";

/*
 * <%= h.changeCase.pascal(name) %>
 */

type <%= h.changeCase.pascal(name) %>Props = {
  children: React.ReactNode;
};

export const <%= h.changeCase.pascal(name) %> = ({ children }: <%= h.changeCase.pascal(name) %>Props) => {
  return <div className={css["root"]}>{children}</div>;
};
