// 21 язык приложения. native — самоназвание языка на нём самом.
export type AppLanguage =
  | "es" | "en" | "pt" | "de" | "fr" | "ja" | "tr" | "ko" | "hi"
  | "it" | "pl" | "uk" | "nl" | "ro" | "ru" | "ar" | "sh" | "el"
  | "cs" | "sv" | "hu";

export const APP_LANGUAGES: { code: AppLanguage; native: string }[] = [
  { code: "es", native: "Español" },
  { code: "en", native: "English" },
  { code: "pt", native: "Português" },
  { code: "de", native: "Deutsch" },
  { code: "fr", native: "Français" },
  { code: "ja", native: "日本語" },
  { code: "tr", native: "Türkçe" },
  { code: "ko", native: "한국어" },
  { code: "hi", native: "हिन्दी" },
  { code: "it", native: "Italiano" },
  { code: "pl", native: "Polski" },
  { code: "uk", native: "Українська" },
  { code: "nl", native: "Nederlands" },
  { code: "ro", native: "Română" },
  { code: "ru", native: "Русский" },
  { code: "ar", native: "العربية" },
  { code: "sh", native: "Srpskohrvatski" },
  { code: "el", native: "Ελληνικά" },
  { code: "cs", native: "Čeština" },
  { code: "sv", native: "Svenska" },
  { code: "hu", native: "Magyar" },
];
