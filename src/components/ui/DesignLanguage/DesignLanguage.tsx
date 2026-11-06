"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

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
        <summary className={css["accent-summary"]}>hsl</summary>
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
              {copied ? "copied" : "copy"}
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

/*
 * DesignLanguage
 */

export const DesignLanguage = () => {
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
            <AccentColorSwatch
              key={name}
              name={name}
              themeVersion={themeVersion}
            />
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
