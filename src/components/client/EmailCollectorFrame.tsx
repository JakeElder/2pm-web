import type { ReactNode } from "react";

import css from "../server/EmailCollector.module.css";
import { EmailCollectorLoadingMatrix } from "./EmailCollectorLoadingMatrix";

export const EmailCollectorLoadingMessage = () => (
  <div
    className={css["loading"]}
    role="status"
    aria-label="Loading"
    data-testid="email-collector-loading"
  >
    &raquo; loading <EmailCollectorLoadingMatrix />
  </div>
);

export const EmailCollectorFrame = ({
  loading = false,
  registered = false,
  showMessage = true,
  children,
}: {
  loading?: boolean;
  registered?: boolean;
  showMessage?: boolean;
  children: ReactNode;
}) => {
  return (
    <div className={css["root"]}>
      {showMessage ? (
        loading ? (
          <EmailCollectorLoadingMessage />
        ) : registered ? (
          <p
            className={css["description"]}
            data-testid="email-collector-registered"
          >
            &raquo; signed up. let's go 🚀
          </p>
        ) : (
          <p className={css["description"]}>
            &raquo; sign up to receive updates
          </p>
        )
      ) : null}
      {children}
    </div>
  );
};
