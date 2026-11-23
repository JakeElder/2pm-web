"use client";

import { Combobox } from "@base-ui/react/combobox";
import flagCatalog from "pixel-flags/flags.json" with { type: "json" };
import { Close, Languages } from "pixelarticons/react";
import type { KeyboardEvent, PointerEvent } from "react";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { getLanguageNames } from "./languageNames";
import css from "./LanguageSelector.module.css";

const flagUrls = import.meta.glob<string>(
  "/node_modules/pixel-flags/svg/*.svg",
  {
    eager: true,
    query: "?url&no-inline",
    import: "default",
  },
);

export type LanguageOption = {
  code: string;
  slug?: string;
  country: string;
  nativeName: string;
  englishName: string;
  flag: string;
};

const localeCodesBySlug: Record<string, string> = {
  "gb-united-kingdom": "en",
  "jp-japan": "ja",
  "sa-saudi-arabia": "ar",
  "kr-south-korea": "ko",
  "cn-china": "zh",
};

export const defaultLanguages: LanguageOption[] = flagCatalog.flags.map(
  ({ code, name, slug }) => {
    const names = getLanguageNames(code, slug);
    return {
      code: localeCodesBySlug[slug] ?? code ?? slug,
      slug,
      country: name,
      nativeName: names.nativeName ?? name,
      englishName: names.englishName ?? name,
      flag: flagUrls[`/node_modules/pixel-flags/svg/${slug}.svg`],
    };
  },
);

const languageKey = (language: LanguageOption) =>
  language.slug ?? language.code;

type LanguageSelectorProps = {
  languages?: LanguageOption[];
  defaultLanguage?: string;
  initialOpen?: boolean;
};

export const LanguageSelector = ({
  languages = defaultLanguages,
  defaultLanguage = "en",
  initialOpen = false,
}: LanguageSelectorProps) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(initialOpen);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const selected =
    languages.find((language) => language.code === defaultLanguage) ??
    languages[0];
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const visibleLanguages = useMemo(
    () =>
      languages.filter((language) =>
        `${language.country} ${language.code} ${language.nativeName} ${language.englishName}`
          .toLocaleLowerCase()
          .includes(normalizedQuery),
      ),
    [languages, normalizedQuery],
  );

  if (!selected) {
    return null;
  }

  const onOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setQuery("");
    }
  };

  const onPopupKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      event.key === "Escape" &&
      document.activeElement === searchRef.current
    ) {
      event.preventDefault();
      event.stopPropagation();
      searchRef.current?.blur();
    }
  };

  const onPopupPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (contentRef.current?.contains(event.target as Node)) {
      return;
    }
    if (document.activeElement === searchRef.current) {
      event.preventDefault();
      searchRef.current?.blur();
      return;
    }
    onOpenChange(false);
  };

  return (
    <div ref={containerRef} className={css["root"]}>
      <Combobox.Root
        items={visibleLanguages}
        filter={null}
        value={selected}
        open={open}
        onOpenChange={onOpenChange}
        onValueChange={() => onOpenChange(false)}
        inputValue={query}
        onInputValueChange={setQuery}
        itemToStringLabel={(language) => language.englishName}
        itemToStringValue={languageKey}
        modal
      >
        <Combobox.Trigger
          className={css["trigger"]}
          aria-label={t("language-selector.trigger.aria", {
            language: selected.englishName,
          })}
          data-testid="language-selector"
        >
          <Languages className={css["trigger-icon"]} aria-hidden="true" />
          <img
            className={css["trigger-flag"]}
            src={selected.flag}
            width={16}
            height={12}
            alt=""
          />
        </Combobox.Trigger>

        <Combobox.Portal container={containerRef}>
          <Combobox.Backdrop className={css["backdrop"]} />
          <Combobox.Positioner
            className={css["positioner"]}
            positionMethod="fixed"
            style={{
              inset: 0,
              width: "100vw",
              height: "100dvh",
              transform: "none",
            }}
          >
            <Combobox.Popup
              className={css["popover"]}
              role="dialog"
              aria-modal="true"
              aria-label={t("language-selector.dialog.aria")}
              onKeyDownCapture={onPopupKeyDown}
              onPointerDown={onPopupPointerDown}
            >
              <div ref={contentRef} className={css["content"]}>
                <div className={css["header"]}>
                  <Combobox.Label>
                    {t("language-selector.label")}
                  </Combobox.Label>
                  <button
                    className={css["close"]}
                    type="button"
                    onClick={() => onOpenChange(false)}
                  >
                    {t("language-selector.action.close")}
                  </button>
                </div>

                <div className={css["search-field"]}>
                  <Combobox.Input
                    ref={searchRef}
                    className={css["search"]}
                    type="search"
                    placeholder={t("language-selector.search.label-current")}
                    aria-label={t("language-selector.search.label-current")}
                    autoComplete="off"
                    spellCheck={false}
                  />
                  {query ? (
                    <button
                      className={css["search-clear"]}
                      type="button"
                      aria-label={t("language-selector.search.clear-aria")}
                      onClick={() => {
                        setQuery("");
                        searchRef.current?.focus();
                      }}
                    >
                      <Close aria-hidden="true" />
                    </button>
                  ) : null}
                </div>

                <Combobox.Empty className={css["empty"]}>
                  {t("language-selector.empty")}
                </Combobox.Empty>
                <Combobox.List className={css["options"]}>
                  {(language: LanguageOption) => (
                    <Combobox.Item
                      className={css["option"]}
                      key={languageKey(language)}
                      value={language}
                      render={
                        <a
                          href={`?lang=${encodeURIComponent(language.code)}`}
                          role="link"
                          data-testid={`language-option-${languageKey(language)}`}
                        />
                      }
                    >
                      <img
                        className={css["option-flag"]}
                        src={language.flag}
                        width={24}
                        height={18}
                        alt=""
                      />
                      <span className={css["option-label"]}>
                        <span>{language.nativeName}</span>
                        {language.nativeName !== language.englishName ? (
                          <span className={css["english-name"]}>
                            {language.englishName}
                          </span>
                        ) : null}
                      </span>
                    </Combobox.Item>
                  )}
                </Combobox.List>
              </div>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    </div>
  );
};
