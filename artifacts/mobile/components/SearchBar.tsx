import { Icon } from "@/components/Icon";
import { useColors } from "@/hooks/useColors";
import { useTranslations } from "@/hooks/useTranslations";
import React from "react";
import { Platform, Pressable, StyleSheet, TextInput, View } from "react-native";

type Props = {
  value: string;
  onChange: (v: string) => void;
  onSubmit?: () => void;
};

export function SearchBar({ value, onChange, onSubmit }: Props) {
  const c = useColors();
  const t = useTranslations();
  return (
    <View style={[styles.wrap, { backgroundColor: c.card, borderColor: c.border }]}>
      <Icon name="search" size={18} color={c.mutedForeground} />
      <TextInput
        style={[
          styles.input,
          {
            color: c.foreground,
            ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : {}),
          },
        ]}
        value={value}
        onChangeText={onChange}
        placeholder={t.searchPlaceholder}
        placeholderTextColor={c.mutedForeground}
        returnKeyType="search"
        onSubmitEditing={onSubmit}
      />
      {value.length > 0 ? (
        <Pressable hitSlop={8} onPress={() => onChange("")}>
          <Icon name="x" size={18} color={c.mutedForeground} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
  },
  input: {
    flex: 1,
    fontFamily: "Inter_500Medium",
    fontSize: 15,
    paddingVertical: 0,
  },
});
