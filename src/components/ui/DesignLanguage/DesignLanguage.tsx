import type React from "react";

import { t } from "../../../lib/i18n/t";
import css from "./DesignLanguage.module.css";

const SEMANTIC_COLORS = [
  "base",
  "mantle",
  "crust",
  "text",
  "subtext0",
  "subtext1",
  "overlay0",
  "overlay1",
  "overlay2",
  "surface0",
  "surface1",
  "surface2",
] as const;

const ACCENT_COLORS = [
  "rosewater",
  "flamingo",
  "pink",
  "mauve",
  "red",
  "maroon",
  "peach",
  "yellow",
  "green",
  "teal",
  "sky",
  "sapphire",
  "blue",
  "lavender",
] as const;

const SURFACES = [
  "base",
  "mantle",
  "crust",
  "surface0",
  "surface1",
  "surface2",
] as const;
const TEXT_COLORS = [
  "text",
  "subtext0",
  "subtext1",
  "overlay0",
  "overlay1",
  "overlay2",
] as const;
const TEXT_ACCENTS = ["red", "green", "yellow", "blue", "mauve"] as const;

type ColorSwatchProps = {
  name: string;
};

const ColorSwatch = ({ name }: ColorSwatchProps) => {
  return (
    <div className={css["swatch"]}>
      <div
        className={css["color"]}
        style={{ background: `var(--${name})` }}
        aria-hidden="true"
      />
      <div className={css["swatch-meta"]}>
        <span className={css["token"]}>{name}</span>
        <span className={css["value"]}>var(--{name})</span>
      </div>
    </div>
  );
};

type SectionProps = {
  children: React.ReactNode;
  title: string;
};

const Section = ({ children, title }: SectionProps) => {
  return (
    <section className={css["section"]}>
      <h2 className={css["section-title"]}>{title}</h2>
      {children}
    </section>
  );
};

type TypeSpecimenProps = {
  children: React.ReactNode;
  className: string;
  label: string;
};

const TypeSpecimen = ({ children, className, label }: TypeSpecimenProps) => {
  return (
    <div className={css["type-specimen"]}>
      <span className={css["type-label"]}>{label}</span>
      <div className={className}>{children}</div>
    </div>
  );
};

export const DesignLanguage = () => {
  return (
    <main className={css["root"]}>
      <header className={css["intro"]}>
        <span className={css["eyebrow"]}>{t("design-language.eyebrow")}</span>
        <h1 className={css["title"]}>{t("design-language.title")}</h1>
        <p className={css["description"]}>
          {t("design-language.description")}
        </p>
      </header>

      <Section title={t("design-language.section.semantic-palette")}>
        <div className={css["palette-grid"]}>
          {SEMANTIC_COLORS.map((name) => (
            <ColorSwatch key={name} name={name} />
          ))}
        </div>
      </Section>

      <Section title={t("design-language.section.accent-palette")}>
        <div className={css["palette-grid"]}>
          {ACCENT_COLORS.map((name) => (
            <ColorSwatch key={name} name={name} />
          ))}
        </div>
      </Section>

      <Section title={t("design-language.section.surfaces")}>
        <div className={css["surface-grid"]}>
          {SURFACES.map((name) => (
            <div
              className={css["surface"]}
              key={name}
              style={{ background: `var(--${name})` }}
            >
              <span className={css["token"]}>{name}</span>
              <span className={css["value"]}>var(--{name})</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title={t("design-language.section.text-styles")}>
        <div className={css["typography"]}>
          <TypeSpecimen
            label={t("design-language.specimen.display")}
            className={css["display"]}
          >
            {t("design-language.specimen-copy.display")}
          </TypeSpecimen>
          <TypeSpecimen
            label={t("design-language.specimen.heading")}
            className={css["heading"]}
          >
            {t("design-language.specimen-copy.heading")}
          </TypeSpecimen>
          <TypeSpecimen
            label={t("design-language.specimen.subheading")}
            className={css["subheading"]}
          >
            {t("design-language.specimen-copy.subheading")}
          </TypeSpecimen>
          <TypeSpecimen
            label={t("design-language.specimen.body")}
            className={css["body-text"]}
          >
            {t("design-language.specimen-copy.body")}
          </TypeSpecimen>
          <TypeSpecimen
            label={t("design-language.specimen.thai")}
            className={css["body-text"]}
          >
            {t("design-language.specimen-copy.thai")}
          </TypeSpecimen>
          <TypeSpecimen
            label={t("design-language.specimen.small")}
            className={css["small"]}
          >
            {t("design-language.specimen-copy.small")}
          </TypeSpecimen>
          <TypeSpecimen
            label={t("design-language.specimen.code")}
            className={css["body-text"]}
          >
            <pre className={css["code"]}>const theme = &quot;dark&quot;;</pre>
          </TypeSpecimen>
          <TypeSpecimen
            label={t("design-language.specimen.link")}
            className={css["body-text"]}
          >
            <span className={css["link"]}>
              {t("design-language.specimen-copy.link")}
            </span>
          </TypeSpecimen>
        </div>
      </Section>

      <Section title={t("design-language.section.text-colors")}>
        <div className={css["text-color-grid"]}>
          {[...TEXT_COLORS, ...TEXT_ACCENTS].map((name) => (
            <div className={css["text-color"]} key={name}>
              <span
                className={css["text-color-sample"]}
                style={{ color: `var(--${name})` }}
              >
                Aa
              </span>
              <span className={css["value"]}>{name}</span>
            </div>
          ))}
        </div>
      </Section>
    </main>
  );
};
