"use client";

import { Combobox } from "@base-ui/react/combobox";
import { Close, Languages } from "pixelarticons/react";
import type { KeyboardEvent, PointerEvent } from "react";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import css from "./LanguageSelector.module.css";

export type LanguageOption = {
  code: string;
  country: string;
  nativeName: string;
  englishName: string;
  flag: string;
};

export const defaultLanguages: LanguageOption[] = [
  {
    code: "en",
    country: "United Kingdom",
    nativeName: "English",
    englishName: "English",
    flag: "/flags/gb-united-kingdom.svg",
  },
  {
    code: "th",
    country: "Thailand",
    nativeName: "ไทย",
    englishName: "Thai",
    flag: "/flags/th-thailand.svg",
  },
  {
    code: "fr",
    country: "France",
    nativeName: "Français",
    englishName: "French",
    flag: "/flags/fr-france.svg",
  },
  {
    code: "ja",
    country: "Japan",
    nativeName: "日本語",
    englishName: "Japanese",
    flag: "/flags/jp-japan.svg",
  },
  {
    code: "ar",
    country: "Saudi Arabia",
    nativeName: "العربية",
    englishName: "Arabic",
    flag: "/flags/sa-saudi-arabia.svg",
  },
  {
    code: "de",
    country: "Germany",
    nativeName: "Deutsch",
    englishName: "German",
    flag: "/flags/de-germany.svg",
  },
  {
    code: "es",
    country: "Spain",
    nativeName: "Español",
    englishName: "Spanish",
    flag: "/flags/es-spain.svg",
  },
  {
    code: "it",
    country: "Italy",
    nativeName: "Italiano",
    englishName: "Italian",
    flag: "/flags/it-italy.svg",
  },
  {
    code: "pt",
    country: "Portugal",
    nativeName: "Português",
    englishName: "Portuguese",
    flag: "/flags/pt-portugal.svg",
  },
  {
    code: "nl",
    country: "Netherlands",
    nativeName: "Nederlands",
    englishName: "Dutch",
    flag: "/flags/nl-netherlands.svg",
  },
  {
    code: "ko",
    country: "South Korea",
    nativeName: "한국어",
    englishName: "Korean",
    flag: "/flags/kr-south-korea.svg",
  },
  {
    code: "zh",
    country: "China",
    nativeName: "中文",
    englishName: "Chinese",
    flag: "/flags/cn-china.svg",
  },
  {
    code: "vi",
    country: "Vietnam",
    nativeName: "Tiếng Việt",
    englishName: "Vietnamese",
    flag: "/flags/vn-vietnam.svg",
  },
  {
    code: "id",
    country: "Indonesia",
    nativeName: "Bahasa Indonesia",
    englishName: "Indonesian",
    flag: "/flags/id-indonesia.svg",
  },
  {
    code: "ms",
    country: "Malaysia",
    nativeName: "Bahasa Melayu",
    englishName: "Malay",
    flag: "/flags/my-malaysia.svg",
  },
  {
    code: "hi",
    country: "India",
    nativeName: "हिन्दी",
    englishName: "Hindi",
    flag: "/flags/in-india.svg",
  },
  {
    code: "bn",
    country: "Bangladesh",
    nativeName: "বাংলা",
    englishName: "Bengali",
    flag: "/flags/bd-bangladesh.svg",
  },
  {
    code: "ru",
    country: "Russia",
    nativeName: "Русский",
    englishName: "Russian",
    flag: "/flags/ru-russia.svg",
  },
  {
    code: "tr",
    country: "Turkey",
    nativeName: "Türkçe",
    englishName: "Turkish",
    flag: "/flags/tr-turkey.svg",
  },
  {
    code: "pl",
    country: "Poland",
    nativeName: "Polski",
    englishName: "Polish",
    flag: "/flags/pl-poland.svg",
  },
  {
    code: "sv",
    country: "Sweden",
    nativeName: "Svenska",
    englishName: "Swedish",
    flag: "/flags/se-sweden.svg",
  },
  {
    code: "da",
    country: "Denmark",
    nativeName: "Dansk",
    englishName: "Danish",
    flag: "/flags/dk-denmark.svg",
  },
  {
    code: "no",
    country: "Norway",
    nativeName: "Norsk",
    englishName: "Norwegian",
    flag: "/flags/no-norway.svg",
  },
  {
    code: "fi",
    country: "Finland",
    nativeName: "Suomi",
    englishName: "Finnish",
    flag: "/flags/fi-finland.svg",
  },
].sort((a, b) => a.englishName.localeCompare(b.englishName));

type LanguageSelectorProps = {
  languages?: LanguageOption[];
  defaultLanguage?: string;
  initialOpen?: boolean;
  onSelect?: (language: LanguageOption) => void;
};

export const LanguageSelector = ({
  languages = defaultLanguages,
  defaultLanguage = "en",
  initialOpen = false,
  onSelect,
}: LanguageSelectorProps) => {
  const { t } = useTranslation();
  const [selectedCode, setSelectedCode] = useState(defaultLanguage);
  const [open, setOpen] = useState(initialOpen);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const selected =
    languages.find((language) => language.code === selectedCode) ??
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

  const selectLanguage = (language: LanguageOption | null) => {
    if (!language) {
      return;
    }
    setSelectedCode(language.code);
    onSelect?.(language);
    setOpen(false);
    setQuery("");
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
        onValueChange={selectLanguage}
        inputValue={query}
        onInputValueChange={setQuery}
        itemToStringLabel={(language) => language.englishName}
        itemToStringValue={(language) => language.code}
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
                      key={language.code}
                      value={language}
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
