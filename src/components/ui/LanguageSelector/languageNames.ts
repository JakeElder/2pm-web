import isoLanguages from "@cospired/i18n-iso-languages";
import englishLanguageNames from "@cospired/i18n-iso-languages/langs/en.json" with { type: "json" };
import { getIso } from "isotolanguage";

isoLanguages.registerLocale(englishLanguageNames);

type LanguageNames = {
  nativeName: string;
  englishName: string;
};

const languageNameOverrides: Record<string, LanguageNames> = {
  "gb-united-kingdom": { nativeName: "English", englishName: "English" },
  "th-thailand": { nativeName: "ไทย", englishName: "Thai" },
  "fr-france": { nativeName: "Français", englishName: "French" },
  "jp-japan": { nativeName: "日本語", englishName: "Japanese" },
  "sa-saudi-arabia": { nativeName: "العربية", englishName: "Arabic" },
  "de-germany": { nativeName: "Deutsch", englishName: "German" },
  "es-spain": { nativeName: "Español", englishName: "Spanish" },
  "it-italy": { nativeName: "Italiano", englishName: "Italian" },
  "pt-portugal": { nativeName: "Português", englishName: "Portuguese" },
  "nl-netherlands": { nativeName: "Nederlands", englishName: "Dutch" },
  "kr-south-korea": { nativeName: "한국어", englishName: "Korean" },
  "cn-china": { nativeName: "中文", englishName: "Chinese" },
  "vn-vietnam": { nativeName: "Tiếng Việt", englishName: "Vietnamese" },
  "id-indonesia": {
    nativeName: "Bahasa Indonesia",
    englishName: "Indonesian",
  },
  "my-malaysia": { nativeName: "Bahasa Melayu", englishName: "Malay" },
  "in-india": { nativeName: "हिन्दी", englishName: "Hindi" },
  "bd-bangladesh": { nativeName: "বাংলা", englishName: "Bengali" },
  "ru-russia": { nativeName: "Русский", englishName: "Russian" },
  "tr-turkey": { nativeName: "Türkçe", englishName: "Turkish" },
  "pl-poland": { nativeName: "Polski", englishName: "Polish" },
  "se-sweden": { nativeName: "Svenska", englishName: "Swedish" },
  "dk-denmark": { nativeName: "Dansk", englishName: "Danish" },
  "no-norway": { nativeName: "Norsk", englishName: "Norwegian" },
  "fi-finland": { nativeName: "Suomi", englishName: "Finnish" },
  "bt-bhutan": { nativeName: "རྫོང་ཁ", englishName: "Dzongkha" },
  "ph-philippines": { nativeName: "Filipino", englishName: "Filipino" },
  "gb-eng-england": { nativeName: "English", englishName: "English" },
  "eu-european-union": { nativeName: "English", englishName: "English" },
  mars: { nativeName: "Martian", englishName: "Martian" },
};

const getPrimaryLanguageCode = (countryCode: string) => {
  const result = getIso(countryCode.toUpperCase(), "country", "languages");
  return Array.isArray(result) && typeof result[0] === "string"
    ? result[0]
    : undefined;
};

const getNativeLanguageName = (languageCode: string) => {
  const result = getIso(languageCode, "language");
  if (
    !result ||
    typeof result !== "object" ||
    Array.isArray(result) ||
    !("original" in result) ||
    typeof result.original !== "string"
  ) {
    return undefined;
  }
  const nativeName = result.original.split(/[,(]/, 1)[0]?.trim();
  return nativeName
    ? nativeName.charAt(0).toUpperCase() + nativeName.slice(1)
    : undefined;
};

export const getLanguageNames = (
  countryCode: string | null,
  slug: string,
): Partial<LanguageNames> => {
  const override = languageNameOverrides[slug];
  if (override) {
    return override;
  }

  const languageCode = countryCode
    ? getPrimaryLanguageCode(countryCode)
    : undefined;
  const nativeName = languageCode
    ? getNativeLanguageName(languageCode)
    : undefined;
  const englishName = languageCode
    ? isoLanguages.getName(languageCode, "en")
    : undefined;

  return { nativeName: nativeName ?? englishName, englishName };
};
