"use client";

import { Combobox } from "@base-ui/react/combobox";
import { Close, Languages } from "pixelarticons/react";
import type { KeyboardEvent, PointerEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import type { LocaleOption } from "../../../lib/i18n/locale-options";
import type { Locale } from "../../../lib/i18n/messages";
import css from "./LanguageSelector.module.css";

const flagUrls = import.meta.glob<string>(
  "/node_modules/pixel-flags/svg/*.svg",
  {
    eager: true,
    query: "?url&no-inline",
    import: "default",
  },
);

const flagUrl = (slug: string) =>
  flagUrls[`/node_modules/pixel-flags/svg/${slug}.svg`];

type LanguageSelectorProps = {
  locale: Locale;
  options: LocaleOption[];
  country?: string;
  initialOpen?: boolean;
};

export const LanguageSelector = ({
  locale,
  options,
  country,
  initialOpen = false,
}: LanguageSelectorProps) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(initialOpen);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const selected =
    options.find(
      (option) => option.locale === locale && option.country === country,
    ) ??
    options.find((option) => option.emblematic && option.locale === locale) ??
    options.find((option) => option.locale === locale);
  useEffect(() => {
    if (!open) {
      return;
    }
    const frame = requestAnimationFrame(() => {
      if (popupRef.current) {
        popupRef.current.scrollTop = 0;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const normalizedQuery = query.trim().toLocaleLowerCase();
  const visibleOptions = useMemo(
    () =>
      options.filter((option) =>
        `${option.countryName} ${option.locale} ${option.nativeName} ${option.englishName}`
          .toLocaleLowerCase()
          .includes(normalizedQuery),
      ),
    [options, normalizedQuery],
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
        items={visibleOptions}
        filter={null}
        value={selected}
        open={open}
        onOpenChange={onOpenChange}
        onValueChange={() => onOpenChange(false)}
        inputValue={query}
        onInputValueChange={setQuery}
        itemToStringLabel={(option: LocaleOption) => option.englishName}
        itemToStringValue={(option: LocaleOption) => option.slug}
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
            src={flagUrl(selected.flagSlug)}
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
              ref={popupRef}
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
                    placeholder={t("language-selector.search.label")}
                    aria-label={t("language-selector.search.label")}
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
                  {(option: LocaleOption) => (
                    <Combobox.Item
                      className={css["option"]}
                      key={option.slug}
                      value={option}
                      render={
                        <a
                          href={`?lang=${encodeURIComponent(option.locale)}&country=${encodeURIComponent(option.country)}`}
                          role="link"
                          data-testid={`language-option-${option.slug}`}
                        />
                      }
                    >
                      <img
                        className={css["option-flag"]}
                        src={flagUrl(option.flagSlug)}
                        width={24}
                        height={18}
                        alt=""
                      />
                      <span className={css["option-label"]}>
                        <span>{option.countryName}</span>
                        <span className={css["language"]}>
                          {option.nativeName}
                        </span>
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
