import type React from "react";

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

/*
 * DesignLanguage
 */

export const DesignLanguage = () => {
  return (
    <main className={css["root"]}>
      <header className={css["intro"]}>
        <span className={css["eyebrow"]}>Design tokens</span>
        <h1 className={css["title"]}>Theme and typography</h1>
        <p className={css["description"]}>
          Every specimen resolves custom properties from the current theme. Use
          this view to check contrast, hierarchy, and palette relationships.
        </p>
      </header>

      <Section title="Semantic palette">
        <div className={css["palette-grid"]}>
          {SEMANTIC_COLORS.map((name) => (
            <ColorSwatch key={name} name={name} />
          ))}
        </div>
      </Section>

      <Section title="Accent palette">
        <div className={css["palette-grid"]}>
          {ACCENT_COLORS.map((name) => (
            <ColorSwatch key={name} name={name} />
          ))}
        </div>
      </Section>

      <Section title="Surfaces">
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

      <Section title="Text styles">
        <div className={css["typography"]}>
          <TypeSpecimen label="Display" className={css["display"]}>
            Build for the open web.
          </TypeSpecimen>
          <TypeSpecimen label="Heading" className={css["heading"]}>
            Clear hierarchy at every size
          </TypeSpecimen>
          <TypeSpecimen label="Subheading" className={css["subheading"]}>
            A calm, readable interface
          </TypeSpecimen>
          <TypeSpecimen label="Body" className={css["body-text"]}>
            Body copy uses a relaxed line height for longer passages. It should
            remain legible without competing with page headings.
          </TypeSpecimen>
          <TypeSpecimen label="Thai" className={css["body-text"]}>
            ภาษาไทยควรอ่านง่ายและเป็นธรรมชาติ
          </TypeSpecimen>
          <TypeSpecimen label="Small" className={css["small"]}>
            Supporting metadata, timestamps, and helper text
          </TypeSpecimen>
          <TypeSpecimen label="Code" className={css["body-text"]}>
            <pre className={css["code"]}>const theme = &quot;dark&quot;;</pre>
          </TypeSpecimen>
          <TypeSpecimen label="Link" className={css["body-text"]}>
            <span className={css["link"]}>A link-colored text sample</span>
          </TypeSpecimen>
        </div>
      </Section>

      <Section title="Text colors">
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
