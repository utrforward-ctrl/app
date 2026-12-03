import { translations } from "@/i18n/translations";
import { useSettings } from "@/contexts/SettingsContext";

export function useTranslations() {
  const { language } = useSettings();
  return translations[language];
}
