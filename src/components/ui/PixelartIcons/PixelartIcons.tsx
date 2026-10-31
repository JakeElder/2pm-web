"use client";

import * as pixelarticons from "pixelarticons/react";
import { type ComponentType, type SVGProps, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import css from "./PixelartIcons.module.css";

type IconComponent = ComponentType<SVGProps<SVGSVGElement>>;

const ICONS = Object.entries(pixelarticons) as [string, IconComponent][];

export const PixelartIcons = () => {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLowerCase();
  const visibleIcons = useMemo(
    () =>
      ICONS.filter(([name]) => name.toLowerCase().includes(normalizedQuery)),
    [normalizedQuery],
  );

  return (
    <main className={css["root"]}>
      <header className={css["intro"]}>
        <span className={css["eyebrow"]}>{t("pixelart-icons.eyebrow")}</span>
        <h1 className={css["title"]}>{t("pixelart-icons.title")}</h1>
        <p className={css["description"]}>
          {t("pixelart-icons.description", { total: ICONS.length })}{" "}
          <code className={css["code"]}>pixelarticons/react</code>.
        </p>
      </header>

      <section className={css["section"]}>
        <div className={css["toolbar"]}>
          <label className={css["search"]}>
            <span className={css["search-label"]}>
              {t("pixelart-icons.filter-label")}
            </span>
            <input
              className={css["input"]}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("pixelart-icons.search-placeholder")}
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <span className={css["count"]} aria-live="polite">
            {visibleIcons.length} / {ICONS.length}
          </span>
        </div>

        {visibleIcons.length > 0 ? (
          <div className={css["grid"]}>
            {visibleIcons.map(([name, Icon]) => (
              <div className={css["specimen"]} key={name} title={name}>
                <Icon className={css["icon"]} aria-hidden="true" />
                <span className={css["name"]}>{name}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className={css["empty"]}>
            {t("pixelart-icons.empty", { query })}
          </p>
        )}
      </section>
    </main>
  );
};
