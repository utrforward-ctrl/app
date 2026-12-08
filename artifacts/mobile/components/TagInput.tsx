import { Icon } from "@/components/Icon";
import * as Haptics from "expo-haptics";
import React, { useEffect, useState } from "react";
import {
  Modal,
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
  // Сообщает экрану, что открыта панель ввода тега: в это время авто-прокрутку
  // карточки от клавиатуры нужно отключить, иначе текст карточки уползает вверх.
  onEditingChange?: (editing: boolean) => void;
};

export function TagInput({ tags, onChange, onEditingChange }: Props) {
  const c = useColors();
  const t = useTranslations();
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(false);

  // Если компонент размонтировали, пока панель была открыта, — снять блокировку.
  useEffect(() => {
    return () => onEditingChange?.(false);
  }, []);

  const startAdding = () => {
    setAdding(true);
    onEditingChange?.(true);
  };

  const submit = () => {
    const v = draft.trim().replace(/^#/, "");
    if (v && !tags.includes(v)) {
      onChange([...tags, v]);
    }
    setDraft("");
    setAdding(false);
    onEditingChange?.(false);
  };

  const remove = (t: string) => {
    if (Platform.OS !== "web") Haptics.selectionAsync();
    onChange(tags.filter((x) => x !== t));
  };

  const field = (autoFocus: boolean) => (
    <TextInput
      value={draft}
      onChangeText={setDraft}
      onBlur={submit}
      onSubmitEditing={submit}
      autoFocus={autoFocus}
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
  );

  // On phones the inline input sits at the very bottom of the card: the
  // keyboard either covers it, or the card scrolls up and the card text
  // disappears off-screen. Instead, the input floats in a bar right above
  // the keyboard while the card stays in place and fully visible.
  const floatingBar = Platform.OS !== "web" && (
    <Modal
      transparent
      visible
      animationType="none"
      onRequestClose={submit}
      softwareKeyboardLayoutMode="resize"
    >
      <Pressable style={StyleSheet.absoluteFill} onPress={submit} />
      <View style={styles.floatingWrap}>
        <View
          style={[
            styles.floatingBar,
            { backgroundColor: c.card, borderColor: c.border },
          ]}
        >
          <Icon name="tag" size={14} color={c.mutedForeground} />
          {field(true)}
          <Pressable
            onPress={submit}
            hitSlop={8}
            style={[styles.doneBtn, { backgroundColor: c.primary }]}
          >
            <Icon name="check" size={14} color={c.primaryForeground} />
          </Pressable>
        </View>
      </View>
    </Modal>
  );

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
        {adding && Platform.OS === "web" ? (
          field(true)
        ) : (
          <Pressable
            onPress={startAdding}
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
      {adding && floatingBar}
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
  floatingWrap: {
    flex: 1,
    justifyContent: "flex-end",
  },
  floatingBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 12,
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
  },
  doneBtn: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
});
