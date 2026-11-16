import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import css from "../server/EmailCollector.module.css";
import { EmailCollectorLoadingMatrix } from "./EmailCollectorLoadingMatrix";

export const EmailCollectorFrame = ({
  loading = false,
  registered = false,
  children,
}: {
  loading?: boolean;
  registered?: boolean;
  children: ReactNode;
}) => {
  const { t } = useTranslation();
  return (
    <div className={css["root"]}>
      {loading ? (
        <div
          className={css["loading"]}
          role="status"
          aria-label={t("email-collector.status.loading-label")}
          data-testid="email-collector-loading"
        >
          &raquo; {t("email-collector.status.loading")}{" "}
          <EmailCollectorLoadingMatrix />
        </div>
      ) : registered ? (
        <p
          className={css["description"]}
          data-testid="email-collector-registered"
        >
          &raquo; {t("email-collector.status.registered")}
        </p>
      ) : (
        <p className={css["description"]}>
          &raquo; {t("hero.sign-up-updates")}
        </p>
      )}
      {children}
    </div>
  );
};
