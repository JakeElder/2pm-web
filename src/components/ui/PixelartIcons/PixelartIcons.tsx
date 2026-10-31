"use client";

import * as pixelarticons from "pixelarticons/react";
import { type ComponentType, type SVGProps, useMemo, useState } from "react";

import css from "./PixelartIcons.module.css";

type IconComponent = ComponentType<SVGProps<SVGSVGElement>>;

const ICONS = Object.entries(pixelarticons) as [string, IconComponent][];

export const PixelartIcons = () => {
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
        <span className={css["eyebrow"]}>Icon library</span>
        <h1 className={css["title"]}>Pixelarticons</h1>
        <p className={css["description"]}>
          {ICONS.length} icons on a 24 by 24 grid. Every icon inherits the
          current text color. Import components from{" "}
          <code className={css["code"]}>pixelarticons/react</code>.
        </p>
      </header>

      <section className={css["section"]}>
        <div className={css["toolbar"]}>
          <label className={css["search"]}>
            <span className={css["search-label"]}>Filter icons</span>
            <input
              className={css["input"]}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by component name"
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
          <p className={css["empty"]}>No icons match &quot;{query}&quot;.</p>
        )}
      </section>
    </main>
  );
};
