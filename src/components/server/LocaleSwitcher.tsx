import { messages } from "../../lib/i18n/messages";
import { getLocale } from "../../lib/i18n/request";

export const LocaleSwitcher = () => {
  const locale = getLocale();
  const target = locale === "en" ? "th" : "en";

  return (
    <footer>
      <a data-testid="locale-switch" href={`/?lang=${target}`}>
        {messages[locale].switchLanguage}
      </a>
    </footer>
  );
};
