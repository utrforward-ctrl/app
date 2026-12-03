import { Icon } from "@/components/Icon";
import * as Haptics from "expo-haptics";
import React from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";

type Props = {
  title: string;
  subtitle: string;
  count: number;
  icon: string;
  accent: string;
  disabled?: boolean;
  onPress: () => void;
};

export function DeckButton({
  title,
  subtitle,
  count,
  icon,
  accent,
  disabled,
  onPress,
}: Props) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => {
        if (Platform.OS !== "web") {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
        onPress();
      }}
      disabled={disabled}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: c.card,
          borderColor: c.border,
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
          transform: [{ scale: pressed && !disabled ? 0.98 : 1 }],
        },
      ]}
    >
      <View
        style={[
          styles.iconBox,
          { backgroundColor: accent + "22", borderColor: accent + "55" },
        ]}
      >
        <Icon name={icon} size={22} color={accent} />
      </View>
      <View style={styles.middle}>
        <Text style={[styles.title, { color: c.foreground }]}>{title}</Text>
        <Text style={[styles.subtitle, { color: c.mutedForeground }]}>
          {subtitle}
        </Text>
      </View>
      <View style={styles.bottom}>
        <Text style={[styles.count, { color: count > 0 ? accent : c.mutedForeground }]}>
          {count}
        </Text>
        <Icon
          name="chevron-right"
          size={20}
          color={disabled ? c.mutedForeground : c.foreground}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "column",
    justifyContent: "space-between",
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  middle: {
    gap: 3,
    marginTop: 10,
  },
  title: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
    letterSpacing: -0.2,
  },
  subtitle: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
  },
  bottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 4,
    paddingTop: 10,
  },
  count: {
    fontFamily: "Inter_700Bold",
    fontSize: 22,
    letterSpacing: -0.5,
    minWidth: 24,
    textAlign: "right",
  },
});
