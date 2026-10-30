import { getLocale } from "../../lib/i18n/request";
import { t } from "../../lib/i18n/t";

export const LocaleSwitcher = () => {
  const locale = getLocale();
  const target = locale === "en" ? "th" : "en";

  return (
    <footer>
      <a data-testid="locale-switch" href={`/?lang=${target}`}>
        {t("locale-switch.action.switch")}
      </a>
    </footer>
  );
};
