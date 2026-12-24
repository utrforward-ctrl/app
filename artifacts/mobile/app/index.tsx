import { Icon } from "@/components/Icon";
import { DeckButton } from "@/components/DeckButton";
import { SearchBar } from "@/components/SearchBar";
import { StatsBar } from "@/components/StatsBar";
import { StatsModal } from "@/components/StatsModal";
import { useCards } from "@/contexts/CardsContext";
import { useSettings } from "@/contexts/SettingsContext";
import { useColors } from "@/hooks/useColors";
import { useTranslations } from "@/hooks/useTranslations";
import { dateSearchTokens, startOfDay, startOfTomorrow } from "@/utils/dateUtils";
import { isAudioCard } from "@/utils/audioCardUtils";
import { hasContent } from "@/utils/cardContent";
import {
  applyCustomFilters,
  DEFAULT_CUSTOM_FILTERS,
  loadCustomFilters,
  subscribeCustomFilters,
  type CustomFilters,
} from "@/utils/customDeckFilters";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function Home() {
  const c = useColors();
  const t = useTranslations();
  const scheme = useColorScheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { cards, addCard, ready, synced, plan, cardLimitBlocked } = useCards();
  // Аудит 19.12: пустые карточки не учитываются нигде — ни в счётчиках,
  // ни в колодах, ни в поиске, ни в лимите пробного периода.
  const realCards = useMemo(() => cards.filter(hasContent), [cards]);
  const { mirrorMode } = useSettings();
  const [query, setQuery] = useState("");
  const [statsOpen, setStatsOpen] = useState(false);

  const now = Date.now();
  const sToday = startOfDay(now);
  const sTomorrow = startOfTomorrow(now);

  const todayIds = useMemo(
    () =>
      realCards
        .filter((c) => c.reviewAt >= sToday && c.reviewAt < sTomorrow)
        .sort((a, b) => a.reviewAt - b.reviewAt)
        .map((c) => c.id),
    [cards, sToday, sTomorrow],
  );
  const overdueIds = useMemo(
    () =>
      realCards
        .filter((c) => c.reviewAt < sToday)
        .sort((a, b) => a.reviewAt - b.reviewAt)
        .map((c) => c.id),
    [cards, sToday],
  );

  const audioTodayIds = useMemo(
    () =>
      realCards
        .filter((c) => isAudioCard(c) && c.reviewAt >= sToday && c.reviewAt < sTomorrow)
        .sort((a, b) => a.reviewAt - b.reviewAt)
        .map((c) => c.id),
    [cards, sToday, sTomorrow],
  );
  // «Пользовательская колода»: фильтры хранятся на устройстве, главный экран
  // пересчитывает колоду при их смене (экран /custom-deck сообщает через подписку).
  const [customFilters, setCustomFilters] = useState<CustomFilters>(DEFAULT_CUSTOM_FILTERS);
  useEffect(() => {
    let alive = true;
    void loadCustomFilters().then((f) => {
      if (alive) setCustomFilters(f);
    });
    const unsub = subscribeCustomFilters((f) => setCustomFilters(f));
    return () => {
      alive = false;
      unsub();
    };
  }, []);
  const customAudioIds = useMemo(
    () =>
      applyCustomFilters(realCards, customFilters)
        .filter((card) => isAudioCard(card))
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((card) => card.id),
    [realCards, customFilters],
  );

  const searchIds = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return realCards
      .filter((card) => {
        const blob = [
          card.front,
          card.back,
          card.tags.join(" "),
          card.scenario ?? "",
          dateSearchTokens(card.createdAt),
          dateSearchTokens(card.reviewAt),
        ]
          .join(" ")
          .toLowerCase();
        return blob.includes(q);
      })
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((c) => c.id);
  }, [cards, query]);

  // due=true для колод «На сегодня»/«Просроченные»: сессия сможет самолечить очередь после синка.
  const open = (ids: string[], label: string, due = false) => {
    if (!ids.length) return;
    router.push({
      pathname: "/session",
      params: { ids: ids.join(","), label, ...(due ? { due: "1" } : {}) },
    });
  };

  // due=true для «Аудио на сегодня»: сессия самолечит очередь после первой синхронизации.
  const openAudio = (ids: string[], label: string, due = false) => {
    if (!ids.length) return;
    router.push({
      pathname: "/audio-session",
      params: { ids: ids.join(","), label, ...(due ? { due: "1" } : {}) },
    });
  };

  const [limitNotice, setLimitNotice] = useState(false);
  const [mirrorNotice, setMirrorNotice] = useState(false);

  const handleAdd = () => {
    if (mirrorMode) {
      setMirrorNotice(true);
      setTimeout(() => setMirrorNotice(false), 4000);
      return;
    }
    if (plan?.cardLimit != null && realCards.length >= plan.cardLimit) {
      setLimitNotice(true);
      setTimeout(() => setLimitNotice(false), 4000);
      return;
    }
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    const card = addCard();
    router.push({
      pathname: "/session",
      params: { ids: card.id, label: t.sessionDefault, isNew: "1" },
    });
  };

  const webPad = Platform.OS === "web" ? 67 : 0;

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <StatusBar barStyle={scheme === "dark" ? "light-content" : "dark-content"} />
      {!ready || (!synced && realCards.length === 0) ? (
        <View style={[styles.loading, { backgroundColor: c.background }]}>
          <Text style={[styles.loadingText, { color: c.mutedForeground }]}>
            {t.loadingCards}
          </Text>
          <Text style={[styles.loadingHint, { color: c.mutedForeground }]}>
            {t.loadingCardsHint}
          </Text>
        </View>
      ) : null}

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          {
            paddingTop: Math.max(insets.top, 12) + webPad + 4,
            paddingBottom: insets.bottom + 100,
          },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <View>
            <Text style={[styles.title, { color: c.foreground }]}>{t.appTitle}</Text>
            <Text style={[styles.subtitle, { color: c.mutedForeground }]}>{t.appSubtitle}</Text>
          </View>
          <View style={styles.headerBtns}>
            <Pressable
              onPress={() => setStatsOpen(true)}
              hitSlop={8}
              style={({ pressed }) => [
                styles.headerBtn,
                { backgroundColor: c.muted, borderColor: c.border, opacity: pressed ? 0.75 : 1 },
              ]}
            >
              <Icon name="bar-chart-2" size={20} color={c.foreground} />
            </Pressable>
            <Pressable
              onPress={() => router.push("/settings")}
              hitSlop={8}
              style={({ pressed }) => [
                styles.headerBtn,
                { backgroundColor: c.muted, borderColor: c.border, opacity: pressed ? 0.75 : 1 },
              ]}
            >
              <Icon name="settings" size={20} color={c.foreground} />
            </Pressable>
          </View>
        </View>

        <StatsBar total={realCards.length} today={todayIds.length} overdue={overdueIds.length} />

        {plan?.plan === "free" && plan.cardLimit != null ? (
          <View style={styles.planBanner}>
            <Text style={[styles.planBannerText, { color: c.mutedForeground }]}>
              {plan.trialDaysLeft != null ? t.planTrialLeft(plan.trialDaysLeft) + "  ·  " : ""}
              {t.planCardsCount(realCards.length, plan.cardLimit)}
            </Text>
          </View>
        ) : null}
        {(cardLimitBlocked || limitNotice) && plan?.cardLimit != null ? (
          <View style={[styles.planLimitBox, { borderColor: "#ff4444" }]}>
            <Text style={[styles.planLimitText, { color: "#ff4444" }]}>
              {t.planCardLimit(plan.cardLimit)}
            </Text>
          </View>
        ) : null}

        {mirrorNotice ? (
          <View style={[styles.planLimitBox, { borderColor: "#d97706", backgroundColor: "rgba(217,119,6,0.08)" }]}>
            <Text style={[styles.planLimitText, { color: "#d97706" }]}>
              {t.mirrorReadonlyHint}
            </Text>
          </View>
        ) : null}

        <SearchBar value={query} onChange={setQuery} />

        <View style={styles.decks}>
          <Text style={[styles.sectionTitle, { color: c.mutedForeground }]}>{t.sectionToday}</Text>

          <DeckButton
            title={t.deckToday}
            subtitle={todayIds.length ? t.deckTodaySubActive : t.deckTodaySubEmpty}
            count={todayIds.length}
            icon="sun"
            accent={c.today}
            disabled={todayIds.length === 0}
            onPress={() => open(todayIds, t.deckToday, true)}
          />

          <DeckButton
            title={t.deckOverdue}
            subtitle={overdueIds.length ? t.deckOverdueSubActive : t.deckOverdueSubEmpty}
            count={overdueIds.length}
            icon="alert-circle"
            accent={c.overdue}
            disabled={overdueIds.length === 0}
            onPress={() => open(overdueIds, t.deckOverdue, true)}
          />

          <DeckButton
            title={t.deckSearch}
            subtitle={
              query.trim().length === 0
                ? t.deckSearchSubHint
                : searchIds.length
                  ? `«${query.trim()}»`
                  : t.deckSearchSubEmpty(query.trim())
            }
            count={searchIds.length}
            icon="search"
            accent={c.search}
            disabled={searchIds.length === 0}
            onPress={() => {
              if (!searchIds.length) return;
              router.push({
                pathname: "/session",
                params: { ids: searchIds.join(","), label: `${t.deckSearch}: «${query.trim()}»`, isBrowse: "1" },
              });
            }}
          />
        </View>

        {synced && realCards.length === 0 ? (
          <View style={[styles.empty, { backgroundColor: c.card, borderColor: c.border }]}>
            <Icon name="inbox" size={28} color={c.mutedForeground} />
            <Text style={[styles.emptyTitle, { color: c.foreground }]}>{t.emptyTitle}</Text>
            <Text style={[styles.emptyText, { color: c.mutedForeground }]}>{t.emptyText}</Text>
          </View>
        ) : null}

        {/* Audio */}
        <View style={styles.decks}>
          <Text style={[styles.sectionTitle, { color: c.mutedForeground }]}>{t.sectionAudio}</Text>
          <DeckButton
            title={t.deckAudioToday}
            subtitle={audioTodayIds.length ? t.deckAudioTodaySubActive : t.deckAudioTodaySubEmpty}
            count={audioTodayIds.length}
            icon="volume-2"
            accent={c.audio}
            disabled={audioTodayIds.length === 0}
            onPress={() => openAudio(audioTodayIds, t.deckAudioToday, true)}
          />
          <DeckButton
            title={t.deckCustom}
            subtitle={customAudioIds.length ? t.deckCustomSubActive : t.deckCustomSubEmpty}
            count={customAudioIds.length}
            icon="volume-2"
            accent={c.audio}
            disabled={customAudioIds.length === 0}
            onPress={() => openAudio(customAudioIds, t.deckCustom)}
          />
          <Pressable
            onPress={() => router.push("/custom-deck")}
            style={({ pressed }) => [
              styles.configureLink,
              { backgroundColor: c.muted, borderColor: c.border, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Icon name="settings" size={26} color={c.mutedForeground} />
            <Text style={[styles.configureLinkText, { color: c.foreground }]}>
              {t.cdeckConfigure}
            </Text>
          </Pressable>
        </View>
      </ScrollView>

      <Pressable
        onPress={handleAdd}
        style={({ pressed }) => [
          styles.fab,
          {
            backgroundColor: c.primary,
            bottom: insets.bottom + 20,
            opacity: pressed ? 0.85 : 1,
            transform: [{ scale: pressed ? 0.95 : 1 }],
            shadowColor: c.primary,
          },
        ]}
      >
        <Icon name="plus" size={26} color={c.primaryForeground} />
      </Pressable>

      <StatsModal visible={statsOpen} onClose={() => setStatsOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, gap: 18 },
  header: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    paddingHorizontal: 4,
  },
  title: { fontFamily: "Inter_700Bold", fontSize: 30, letterSpacing: -0.8 },
  subtitle: { fontFamily: "Inter_500Medium", fontSize: 13, marginTop: 2, letterSpacing: 0.2 },
  headerBtns: { flexDirection: "row", gap: 8 },
  headerBtn: {
    width: 42,
    height: 42,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  decks: { gap: 10 },
  sectionTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1,
    textTransform: "uppercase",
    paddingHorizontal: 4,
    marginBottom: 2,
  },
  empty: { padding: 28, borderRadius: 20, borderWidth: 1, alignItems: "center", gap: 8 },
  emptyTitle: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
  emptyText: { fontFamily: "Inter_400Regular", fontSize: 13, textAlign: "center" },
  loading: {
    position: "absolute",
    inset: 0,
    zIndex: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: { fontFamily: "Inter_500Medium", fontSize: 16 },
  loadingHint: { fontFamily: "Inter_400Regular", fontSize: 13, marginTop: 10, textAlign: "center", paddingHorizontal: 32, lineHeight: 18 },
  fab: {
    position: "absolute",
    right: 22,
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  planBanner: {
    paddingHorizontal: 4,
    marginTop: -6,
  },
  planBannerText: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
  },
  planLimitBox: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: -6,
  },
  planLimitText: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    textAlign: "center",
  },
  configureLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 16,
    marginTop: -2,
    borderWidth: 1,
    borderRadius: 16,
  },
  configureLinkText: { fontFamily: "Inter_600SemiBold", fontSize: 24, letterSpacing: -0.3 },
});
