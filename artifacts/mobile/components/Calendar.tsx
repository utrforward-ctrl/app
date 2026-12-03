import { Icon } from "@/components/Icon";
import * as Haptics from "expo-haptics";
import React, { useMemo, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";
import { useTranslations } from "@/hooks/useTranslations";
import {
  getMonthGrid,
  isSameDay,
  startOfDay,
} from "@/utils/dateUtils";

type Props = {
  selected: number;
  onSelect: (year: number, month: number, day: number) => void;
};

export function Calendar({ selected, onSelect }: Props) {
  const c = useColors();
  const t = useTranslations();
  const sd = new Date(selected);
  const [view, setView] = useState({
    year: sd.getFullYear(),
    month: sd.getMonth(),
  });

  const grid = useMemo(
    () => getMonthGrid(view.year, view.month),
    [view.year, view.month],
  );
  const todayMs = startOfDay(Date.now());

  const move = (delta: number) => {
    if (Platform.OS !== "web") Haptics.selectionAsync();
    const d = new Date(view.year, view.month + delta, 1);
    setView({ year: d.getFullYear(), month: d.getMonth() });
  };

  return (
    <View style={[styles.wrap, { backgroundColor: c.muted, borderColor: c.border }]}>
      <View style={styles.header}>
        <Pressable
          onPress={() => move(-1)}
          hitSlop={10}
          style={[styles.navBtn, { backgroundColor: c.card }]}
        >
          <Icon name="chevron-left" size={18} color={c.foreground} />
        </Pressable>
        <Text style={[styles.title, { color: c.foreground }]}>
          {t.months[view.month]} {view.year}
        </Text>
        <Pressable
          onPress={() => move(1)}
          hitSlop={10}
          style={[styles.navBtn, { backgroundColor: c.card }]}
        >
          <Icon name="chevron-right" size={18} color={c.foreground} />
        </Pressable>
      </View>

      <View style={styles.weekRow}>
        {t.weekdaysShort.map((w) => (
          <View key={w} style={styles.cell}>
            <Text style={[styles.weekday, { color: c.mutedForeground }]}>{w}</Text>
          </View>
        ))}
      </View>

      <View style={styles.grid}>
        {grid.map((d, i) => {
          if (!d) {
            return <View key={`e${i}`} style={styles.cell} />;
          }
          const ms = d.getTime();
          const isSelected = isSameDay(ms, selected);
          const isToday = isSameDay(ms, todayMs);
          return (
            <Pressable
              key={d.toISOString()}
              onPress={() => {
                if (Platform.OS !== "web") Haptics.selectionAsync();
                onSelect(d.getFullYear(), d.getMonth(), d.getDate());
              }}
              style={styles.cell}
            >
              <View
                style={[
                  styles.dayPill,
                  isSelected && { backgroundColor: c.primary },
                  !isSelected && isToday && { borderWidth: 1.5, borderColor: c.primary },
                ]}
              >
                <Text
                  style={[
                    styles.day,
                    {
                      color: isSelected
                        ? c.primaryForeground
                        : isToday
                          ? c.primary
                          : c.foreground,
                      fontFamily: isSelected || isToday ? "Inter_700Bold" : "Inter_500Medium",
                    },
                  ]}
                >
                  {d.getDate()}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const CELL = `${100 / 7}%`;

const styles = StyleSheet.create({
  wrap: {
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  navBtn: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
  },
  title: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    letterSpacing: -0.2,
  },
  weekRow: {
    flexDirection: "row",
  },
  weekday: {
    fontFamily: "Inter_500Medium",
    fontSize: 10,
    letterSpacing: 0.6,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  cell: {
    width: CELL as unknown as number,
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 2,
  },
  dayPill: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  day: {
    fontSize: 13,
  },
});
