import { Icon } from "@/components/Icon";
import { useColors } from "@/hooks/useColors";
import { useTranslations } from "@/hooks/useTranslations";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

type Props = {
  total: number;
  today: number;
  overdue: number;
};

export function StatsBar({ total, today, overdue }: Props) {
  const c = useColors();
  const t = useTranslations();
  return (
    <View style={[styles.row, { backgroundColor: c.card, borderColor: c.border }]}>
      <Stat icon="layers" label={t.statTotal} value={total} color={c.foreground} sublabel={c.mutedForeground} />
      <View style={[styles.divider, { backgroundColor: c.border }]} />
      <Stat icon="sun" label={t.statToday} value={today} color={c.today} sublabel={c.mutedForeground} />
      <View style={[styles.divider, { backgroundColor: c.border }]} />
      <Stat
        icon="alert-circle"
        label={t.statOverdue}
        value={overdue}
        color={overdue > 0 ? c.overdue : c.mutedForeground}
        sublabel={c.mutedForeground}
      />
    </View>
  );
}

function Stat({
  icon, label, value, color, sublabel,
}: {
  icon: string; label: string; value: number; color: string; sublabel: string;
}) {
  return (
    <View style={styles.stat}>
      <View style={styles.iconRow}>
        <Icon name={icon} size={14} color={color} />
        <Text style={[styles.value, { color }]}>{value}</Text>
      </View>
      <Text style={[styles.label, { color: sublabel }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "stretch",
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderRadius: 18,
    borderWidth: 1,
  },
  stat: { flex: 1, alignItems: "center", gap: 4 },
  iconRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  value: { fontFamily: "Inter_700Bold", fontSize: 22, letterSpacing: -0.5 },
  label: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    letterSpacing: 0.3,
    textTransform: "uppercase",
  },
  divider: { width: StyleSheet.hairlineWidth, marginVertical: 4 },
});
