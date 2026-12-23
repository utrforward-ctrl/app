import { Icon } from "@/components/Icon";
import { useCards } from "@/contexts/CardsContext";
import { useColors } from "@/hooks/useColors";
import { useTranslations } from "@/hooks/useTranslations";
import { isAudioCard } from "@/utils/audioCardUtils";
import { hasContent } from "@/utils/cardContent";
import {
  applyCustomFilters,
  DEFAULT_CUSTOM_FILTERS,
  loadCustomFilters,
  saveCustomFilters,
  type AudioFilter,
  type CustomFilters,
} from "@/utils/customDeckFilters";
import { Stack, useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// «Пользовательская колода» — зеркало веб-версии (site /custom-deck):
// те же фильтры (тег, сценарий, слово, даты, аудио). Фильтры сохраняются
// на устройстве (AsyncStorage) и применяются кнопкой «Пользовательская
// колода» на главном экране; изменения здесь сразу обновляют её счётчик.
export default function CustomDeck() {
  const c = useColors();
  const t = useTranslations();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { cards } = useCards();
  const realCards = useMemo(() => cards.filter(hasContent), [cards]);

  const [filters, setFilters] = useState<CustomFilters>(DEFAULT_CUSTOM_FILTERS);

  useEffect(() => {
    let alive = true;
    void loadCustomFilters().then((f) => {
      if (alive) setFilters(f);
    });
    return () => {
      alive = false;
    };
  }, []);

  const update = (p: Partial<CustomFilters>) => {
    const next = { ...filters, ...p };
    setFilters(next);
    void saveCustomFilters(next);
  };

  const matches = useMemo(() => applyCustomFilters(realCards, filters), [realCards, filters]);
  const audioMatches = useMemo(() => matches.filter(isAudioCard), [matches]);

  const listen = () => {
    if (!audioMatches.length) return;
    router.push({
      pathname: "/audio-session",
      params: { ids: audioMatches.map((m) => m.id).join(","), label: t.deckCustom },
    });
  };

  const audioOptions: { key: AudioFilter; label: string }[] = [
    { key: "any", label: t.cdeckAudioAny },
    { key: "yes", label: t.cdeckAudioYes },
    { key: "no", label: t.cdeckAudioNo },
  ];

  const webPad = Platform.OS === "web" ? 67 : 0;

  const field = (label: string, value: string, onChange: (v: string) => void, placeholder: string) => (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: c.mutedForeground }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={c.mutedForeground}
        style={[styles.fieldInput, { backgroundColor: c.card, borderColor: c.border, color: c.foreground }]}
        autoCapitalize="none"
        autoCorrect={false}
      />
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: Math.max(insets.top, 12) + webPad + 12, paddingBottom: insets.bottom + 100 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <Pressable
            onPress={() => router.replace("/")}
            hitSlop={10}
            style={[styles.backBtn, { backgroundColor: c.muted }]}
          >
            <Icon name="chevron-left" size={20} color={c.foreground} />
          </Pressable>
          <View style={styles.headerText}>
            <Text style={[styles.title, { color: c.foreground }]}>{t.cdeckTitle}</Text>
            <Text style={[styles.subtitle, { color: c.mutedForeground }]}>
              {t.cdeckMatches(matches.length)}
            </Text>
          </View>
        </View>

        {field(t.cdeckTag, filters.tag, (v) => update({ tag: v }), t.cdeckTag)}
        {field(t.cdeckScenario, filters.scenario, (v) => update({ scenario: v }), t.cdeckScenario)}
        {field(t.cdeckWord, filters.word, (v) => update({ word: v }), t.cdeckWord)}
        {field(t.cdeckDateFrom, filters.dateFrom, (v) => update({ dateFrom: v }), "2026-01-01")}
        {field(t.cdeckDateTo, filters.dateTo, (v) => update({ dateTo: v }), "2026-12-31")}

        <View style={styles.field}>
          <Text style={[styles.fieldLabel, { color: c.mutedForeground }]}>{t.cdeckAudio}</Text>
          <View style={styles.segmentRow}>
            {audioOptions.map((opt) => (
              <Pressable
                key={opt.key}
                onPress={() => update({ audio: opt.key })}
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor: filters.audio === opt.key ? c.audio + "22" : c.card,
                    borderColor: filters.audio === opt.key ? c.audio + "55" : c.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    { color: filters.audio === opt.key ? c.audio : c.mutedForeground },
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <Pressable
          onPress={() => {
            setFilters(DEFAULT_CUSTOM_FILTERS);
            void saveCustomFilters(DEFAULT_CUSTOM_FILTERS);
          }}
          style={({ pressed }) => [styles.clearBtn, { borderColor: c.border, backgroundColor: c.muted, opacity: pressed ? 0.75 : 1 }]}
        >
          <Icon name="rotate-ccw" size={15} color={c.mutedForeground} />
          <Text style={[styles.clearText, { color: c.mutedForeground }]}>{t.cdeckClear}</Text>
        </Pressable>

        <Pressable
          onPress={listen}
          disabled={audioMatches.length === 0}
          style={({ pressed }) => [
            styles.listenBtn,
            { backgroundColor: c.audio, opacity: audioMatches.length === 0 ? 0.4 : pressed ? 0.85 : 1 },
          ]}
        >
          <Icon name="volume-2" size={18} color="#fff" />
          <Text style={styles.listenText}>
            {t.cdeckListen} ({audioMatches.length})
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, gap: 14 },
  header: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 4 },
  backBtn: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  headerText: { flex: 1 },
  title: { fontFamily: "Inter_700Bold", fontSize: 22, letterSpacing: -0.4 },
  subtitle: { fontFamily: "Inter_400Regular", fontSize: 13, marginTop: 2 },
  field: { gap: 6 },
  fieldLabel: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 0.8, textTransform: "uppercase" },
  fieldInput: {
    fontFamily: "Inter_500Medium",
    fontSize: 15,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  segmentRow: { flexDirection: "row", gap: 8 },
  segmentBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentText: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  clearBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 12,
    marginTop: 4,
  },
  clearText: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  listenBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 16,
    paddingVertical: 16,
    marginTop: 8,
  },
  listenText: { fontFamily: "Inter_700Bold", fontSize: 16, color: "#fff", letterSpacing: -0.2 },
});
