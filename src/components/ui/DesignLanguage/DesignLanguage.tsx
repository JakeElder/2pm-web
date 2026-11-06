"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { hexToHsl, type Hsl, hslToHex } from "./color";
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
const HSL_CHANNELS = [
  { key: "h", label: "H", max: 360 },
  { key: "s", label: "S", max: 100 },
  { key: "l", label: "L", max: 100 },
] as const;

const ColorSwatch = ({ name }: { name: string }) => {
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

const AccentColorSwatch = ({
  name,
  themeVersion,
}: {
  name: string;
  themeVersion: number;
}) => {
  const { t } = useTranslation();
  const swatch = useRef<HTMLDivElement>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const [hsl, setHsl] = useState<Hsl | null>(null);
  const [themeHex, setThemeHex] = useState<string>();
  const [edited, setEdited] = useState(false);
  const [copied, setCopied] = useState(false);
  const hex = edited && hsl ? hslToHex(hsl) : themeHex;

  useEffect(() => {
    if (!swatch.current) {
      return;
    }
    const value = getComputedStyle(swatch.current)
      .getPropertyValue(`--${name}`)
      .trim();
    setHsl(hexToHsl(value));
    setThemeHex(value.toLowerCase());
    setEdited(false);
    setCopied(false);
  }, [name, themeVersion]);

  useEffect(() => () => clearTimeout(copyTimer.current), []);

  const update = (channel: keyof Hsl, value: number) => {
    setCopied(false);
    setEdited(true);
    setHsl((current) => (current ? { ...current, [channel]: value } : current));
  };

  const copyHex = async () => {
    if (!hex) {
      return;
    }
    try {
      await navigator.clipboard.writeText(hex);
      setCopied(true);
      clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className={css["swatch"]} ref={swatch}>
      <div
        className={css["color"]}
        style={{ background: hex ?? `var(--${name})` }}
        aria-hidden="true"
      />
      <div className={css["swatch-meta"]}>
        <span className={css["token"]}>{name}</span>
        <span className={css["value"]}>var(--{name})</span>
      </div>
      <details className={css["accent-editor"]}>
        <summary className={css["accent-summary"]}>
          {t("design-language.accent.hsl")}
        </summary>
        <div className={css["accent-controls"]}>
          {HSL_CHANNELS.map(({ key, label, max }) => (
            <label className={css["hsl-channel"]} key={key}>
              <span>{label}</span>
              <input
                type="range"
                min={0}
                max={max}
                step={1}
                value={hsl?.[key] ?? 0}
                disabled={!hsl}
                aria-label={`${name} ${label.toLowerCase()}`}
                onChange={(event) =>
                  update(key, event.currentTarget.valueAsNumber)
                }
              />
              <output className={css["hsl-value"]}>{hsl?.[key] ?? 0}</output>
            </label>
          ))}
          <div className={css["hex-row"]}>
            <input
              className={css["hex-value"]}
              aria-label={`${name} hex`}
              readOnly
              value={hex ?? ""}
              onFocus={(event) => event.currentTarget.select()}
            />
            <button
              className={css["hex-copy"]}
              type="button"
              disabled={!hex}
              onClick={() => void copyHex()}
            >
              {copied
                ? t("get-involved.donate.status.copied")
                : t("get-involved.donate.action.copy")}
            </button>
          </div>
        </div>
      </details>
    </div>
  );
};

const Section = ({
  children,
  title,
}: {
  children: ReactNode;
  title: string;
}) => {
  return (
    <section className={css["section"]}>
      <h2 className={css["section-title"]}>{title}</h2>
      {children}
    </section>
  );
};

const TypeSpecimen = ({
  children,
  className,
  label,
}: {
  children: ReactNode;
  className: string;
  label: string;
}) => {
  return (
    <div className={css["type-specimen"]}>
      <span className={css["type-label"]}>{label}</span>
      <div className={className}>{children}</div>
    </div>
  );
};

export const DesignLanguage = () => {
  const { t } = useTranslation();
  const root = useRef<HTMLElement>(null);
  const [themeVersion, setThemeVersion] = useState(0);

  useEffect(() => {
    const theme = root.current?.parentElement;
    if (!theme) {
      return;
    }
    const observer = new MutationObserver(() => {
      setThemeVersion((version) => version + 1);
    });
    observer.observe(theme, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  return (
    <main className={css["root"]} ref={root}>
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
            <AccentColorSwatch
              key={name}
              name={name}
              themeVersion={themeVersion}
            />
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
