import { Icon } from "@/components/Icon";
import * as Haptics from "expo-haptics";
import React, { useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { useColors } from "@/hooks/useColors";
import { useTranslations } from "@/hooks/useTranslations";

type Props = {
  tags: string[];
  onChange: (next: string[]) => void;
};

export function TagInput({ tags, onChange }: Props) {
  const c = useColors();
  const t = useTranslations();
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(false);

  const submit = () => {
    const v = draft.trim().replace(/^#/, "");
    if (v && !tags.includes(v)) {
      onChange([...tags, v]);
    }
    setDraft("");
    setAdding(false);
  };

  const remove = (t: string) => {
    if (Platform.OS !== "web") Haptics.selectionAsync();
    onChange(tags.filter((x) => x !== t));
  };

  return (
    <View style={styles.wrap}>
      <Icon name="tag" size={14} color={c.mutedForeground} />
      <View style={styles.tagsRow}>
        {tags.map((t) => (
          <Pressable
            key={t}
            onPress={() => remove(t)}
            style={[
              styles.tag,
              { backgroundColor: c.accent + "44", borderColor: c.accent + "88" },
            ]}
          >
            <Text style={[styles.tagText, { color: c.foreground }]}>#{t}</Text>
            <Icon name="x" size={11} color={c.mutedForeground} />
          </Pressable>
        ))}
        {adding ? (
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onBlur={submit}
            onSubmitEditing={submit}
            autoFocus
            placeholder={t.tagPlaceholder}
            placeholderTextColor={c.mutedForeground}
            style={[
              styles.tagInput,
              {
                color: c.foreground,
                backgroundColor: c.muted,
                ...(Platform.OS === "web"
                  ? ({ outlineStyle: "none" } as object)
                  : {}),
              },
            ]}
            returnKeyType="done"
            maxLength={24}
          />
        ) : (
          <Pressable
            onPress={() => setAdding(true)}
            style={[styles.addBtn, { borderColor: c.border }]}
            hitSlop={6}
          >
            <Icon name="plus" size={12} color={c.mutedForeground} />
            <Text style={[styles.addLabel, { color: c.mutedForeground }]}>
              {t.tagLabel}
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    paddingTop: 6,
  },
  tagsRow: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    alignItems: "center",
  },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  tagText: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
  },
  tagInput: {
    minWidth: 90,
    height: 26,
    paddingHorizontal: 8,
    borderRadius: 999,
    fontFamily: "Inter_500Medium",
    fontSize: 12,
  },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderStyle: "dashed",
  },
  addLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
  },
});
