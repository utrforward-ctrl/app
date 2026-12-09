import { Icon } from "@/components/Icon";
import * as Haptics from "expo-haptics";
import React, { useEffect, useState } from "react";
import {
  Keyboard,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { useTranslations } from "@/hooks/useTranslations";

type Props = {
  tags: string[];
  onChange: (next: string[]) => void;
  // Сообщает экрану, что открыто окно ввода тега: в это время авто-прокрутку
  // карточки от клавиатуры нужно отключить, иначе текст карточки уползает вверх.
  onEditingChange?: (editing: boolean) => void;
};

export function TagInput({ tags, onChange, onEditingChange }: Props) {
  const c = useColors();
  const t = useTranslations();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(false);

  // Если компонент размонтировали, пока окно было открыто, — снять блокировку.
  useEffect(() => {
    return () => onEditingChange?.(false);
  }, []);

  const startAdding = () => {
    setDraft("");
    setAdding(true);
    onEditingChange?.(true);
  };

  const close = () => {
    Keyboard.dismiss();
    setAdding(false);
    onEditingChange?.(false);
  };

  const submit = () => {
    const v = draft.trim().replace(/^[#]/, "");
    if (v && !tags.includes(v)) {
      if (Platform.OS !== "web") {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
      onChange([...tags, v]);
    }
    setDraft("");
    close();
  };

  const remove = (tag: string) => {
    if (Platform.OS !== "web") Haptics.selectionAsync();
    onChange(tags.filter((x) => x !== tag));
  };

  // Веб: прежнее встроенное поле (там клавиатура не проблема).
  const webField = (
    <TextInput
      value={draft}
      onChangeText={setDraft}
      onBlur={submit}
      onSubmitEditing={submit}
      autoFocus
      placeholder={t.tagPlaceholder}
      placeholderTextColor={c.mutedForeground}
      style={[
        styles.webInput,
        {
          color: c.foreground,
          backgroundColor: c.muted,
          ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : {}),
        },
      ]}
      returnKeyType="done"
      maxLength={24}
    />
  );

  // Телефон: отдельное окно ВВЕРХУ экрана. Клавиатура вырастает снизу и
  // физически не может перекрыть поле, как бы ни вёл себя Android с окнами.
  // Никаких событий клавиатуры и библиотек — работает на любом устройстве.
  const tagWindow = Platform.OS !== "web" && (
    <Modal
      transparent
      visible={adding}
      animationType="fade"
      onRequestClose={submit}
      statusBarTranslucent
      navigationBarTranslucent
      softwareKeyboardLayoutMode="resize"
    >
      <View style={styles.windowRoot} pointerEvents="box-none">
        <Pressable style={StyleSheet.absoluteFill} onPress={submit}>
          <View style={styles.windowScrim} />
        </Pressable>
        <View style={[styles.windowPanelWrap, { paddingTop: insets.top + 12 }]}>
          <View
            style={[
              styles.windowPanel,
              { backgroundColor: c.card, borderColor: c.border },
            ]}
          >
            <View style={styles.windowHeader}>
              <Icon name="tag" size={18} color={c.primary} />
              <Text style={[styles.windowTitle, { color: c.foreground }]}>
                {t.tagNewTitle}
              </Text>
              <Pressable
                onPress={close}
                hitSlop={10}
                style={[styles.windowClose, { backgroundColor: c.muted }]}
              >
                <Icon name="x" size={17} color={c.mutedForeground} />
              </Pressable>
            </View>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              onSubmitEditing={submit}
              autoFocus
              placeholder={t.tagPlaceholder}
              placeholderTextColor={c.mutedForeground}
              style={[
                styles.windowInput,
                {
                  color: c.foreground,
                  backgroundColor: c.muted,
                  borderColor: c.border,
                },
              ]}
              returnKeyType="done"
              maxLength={24}
              selectionColor={c.primary}
            />
            <View style={styles.windowButtons}>
              <Pressable
                onPress={close}
                style={[styles.windowBtnSecondary, { borderColor: c.border }]}
              >
                <Text
                  style={[
                    styles.windowBtnSecondaryText,
                    { color: c.mutedForeground },
                  ]}
                >
                  {t.cancel}
                </Text>
              </Pressable>
              <Pressable
                onPress={submit}
                style={({ pressed }) => [
                  styles.windowBtnPrimary,
                  { backgroundColor: c.primary, opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <Text
                  style={[
                    styles.windowBtnPrimaryText,
                    { color: c.primaryForeground },
                  ]}
                >
                  {t.tagAddAction}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );

  return (
    <View style={styles.wrap}>
      <Icon name="tag" size={14} color={c.mutedForeground} />
      <View style={styles.tagsRow}>
        {tags.map((tag) => (
          <Pressable
            key={tag}
            onPress={() => remove(tag)}
            style={[
              styles.tag,
              { backgroundColor: c.accent + "44", borderColor: c.accent + "88" },
            ]}
          >
            <Text style={[styles.tagText, { color: c.foreground }]}>#{tag}</Text>
            <Icon name="x" size={11} color={c.mutedForeground} />
          </Pressable>
        ))}
        {adding && Platform.OS === "web" ? (
          webField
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
      {tagWindow}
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
  webInput: {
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

  // Окно ввода тега (телефон): панель у верхнего края экрана.
  windowRoot: {
    flex: 1,
  },
  windowScrim: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
  },
  windowPanelWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
  },
  windowPanel: {
    marginHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    gap: 14,
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  windowHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  windowTitle: {
    flex: 1,
    fontFamily: "Inter_600SemiBold",
    fontSize: 17,
  },
  windowClose: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  windowInput: {
    height: 52,
    fontSize: 16,
    fontFamily: "Inter_500Medium",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
  },
  windowButtons: {
    flexDirection: "row",
    gap: 10,
  },
  windowBtnSecondary: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  windowBtnSecondaryText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
  },
  windowBtnPrimary: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  windowBtnPrimaryText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
  },
});
