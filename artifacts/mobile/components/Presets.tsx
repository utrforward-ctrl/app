import * as Haptics from "expo-haptics";
import React from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";
import { useTranslations } from "@/hooks/useTranslations";
import { addDays, addMonths } from "@/utils/dateUtils";

type Props = {
  /** base time stamp from which to calculate (usually now) */
  baseMs: number;
  /** apply preset — sets review time keeping current hour/min */
  onApply: (ms: number) => void;
  /** keep this hour/minute when applying preset */
  hour: number;
  minute: number;
};

export function Presets({ baseMs, onApply, hour, minute }: Props) {
  const c = useColors();
  const t = useTranslations();

  const apply = (p: (typeof t.presets)[number]) => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    let next = baseMs;
    if (p.days) next = addDays(next, p.days);
    if (p.months) next = addMonths(next, p.months);
    if (p.years) next = addMonths(next, p.years * 12);
    const d = new Date(next);
    d.setHours(0, 0, 0, 0);
    onApply(d.getTime());
  };

  return (
    <View style={styles.row}>
      {t.presets.map((p) => (
        <Pressable
          key={p.label}
          onPress={() => apply(p)}
          style={({ pressed }) => [
            styles.btn,
            {
              backgroundColor: c.card,
              borderColor: c.border,
              opacity: pressed ? 0.8 : 1,
              transform: [{ scale: pressed ? 0.96 : 1 }],
            },
          ]}
        >
          <Text style={[styles.label, { color: c.foreground }]}>{p.label}</Text>
          <Text style={[styles.sub, { color: c.mutedForeground }]}>{p.sub}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "center",
  },
  btn: {
    flexBasis: "30%",
    flexGrow: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    gap: 2,
  },
  label: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    letterSpacing: -0.2,
  },
  sub: {
    fontFamily: "Inter_400Regular",
    fontSize: 10,
    letterSpacing: 0.2,
  },
});
