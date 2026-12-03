import colors from "@/constants/colors";
import { useSettings } from "@/contexts/SettingsContext";

export function useColors() {
  const { resolvedTheme } = useSettings();
  const palette = resolvedTheme === "dark" ? colors.dark : colors.light;
  return { ...palette, radius: colors.radius };
}
