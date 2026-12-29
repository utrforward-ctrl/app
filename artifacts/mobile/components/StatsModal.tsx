import { Icon } from "@/components/Icon";
import { useCards } from "@/contexts/CardsContext";
import { useColors } from "@/hooks/useColors";
import { useTranslations } from "@/hooks/useTranslations";
import { startOfDay, startOfTomorrow } from "@/utils/dateUtils";
import { hasContent } from "@/utils/cardContent";
import React, { useMemo } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const LEVEL_COLORS = ["#94a3b8", "#3b82f6", "#0f766e", "#10b981", "#f59e0b", "#8b5cf6"];

function computeStreak(days: Set<string>): number {
  let streak = 0;
  const today = new Date();
  for (let i = 0; i < 365; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const str = d.toISOString().split("T")[0];
    if (days.has(str)) streak++;
    else break;
  }
  return streak;
}

type Props = { visible: boolean; onClose: () => void };

export function StatsModal({ visible, onClose }: Props) {
  const c = useColors();
  const t = useTranslations();
  const insets = useSafeAreaInsets();
  const { cards, reviewedDays } = useCards();
  // Аудит 19.12: пустые карточки не влияют на статистику.
  const realCards = useMemo(() => cards.filter(hasContent), [cards]);

  const stats = useMemo(() => {
    const now = Date.now();
    const sToday = startOfDay(now);
    const sTomorrow = startOfTomorrow(now);

    let todayTotal = 0, todayRemember = 0, todayForget = 0;
    let allTimeSolutions = 0, allTimeForgets = 0;
    // 29.12: 6 уровней = интервал, УЖЕ назначенный последним «Помню» (0 = новые, далее +1/+4/+25/+120/+365 дней).
    const levels = [0, 0, 0, 0, 0, 0];

    for (const card of realCards) {
      const lvl = Math.min(card.rememberCount ?? 0, 5);
      levels[lvl]++;
      allTimeSolutions += card.totalReviews ?? 0;
      allTimeForgets += card.forgetCount ?? 0;
      const rev = card.lastReviewAt;
      if (rev && rev >= sToday && rev < sTomorrow) {
        todayTotal++;
        if (card.lastReviewResult === "remember") todayRemember++;
        else if (card.lastReviewResult === "forget") todayForget++;
      }
    }

    const streak = computeStreak(reviewedDays);
    const maxLevel = Math.max(...levels, 1);
    const wordSet = new Set<string>();
    for (const card of realCards) {
      const text = card.back.replace(/https?:\/\/\S+/g, " ");
      text.toLowerCase()
        .replace(/[^a-zA-Zа-яёА-ЯЁ\u00C0-\u024F\s]/g, " ")
        .split(/\s+/)
        .filter((w: string) => w.length > 1)
        .forEach((w: string) => wordSet.add(w));
    }

    return { todayTotal, todayRemember, todayForget, allTimeSolutions, allTimeForgets, levels, streak, maxLevel, uniqueWords: wordSet.size };
  }, [realCards, reviewedDays]);

  const webPad = Platform.OS === "web" ? 67 : 0;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: c.card, paddingBottom: insets.bottom + 24, flex: 1 }]}>
        <View style={[styles.handle, { backgroundColor: c.border }]} />

        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: c.foreground }]}>{t.statistics}</Text>
          <Pressable onPress={onClose} hitSlop={10} style={[styles.closeBtn, { backgroundColor: c.muted }]}>
            <Icon name="x" size={18} color={c.foreground} />
          </Pressable>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }}>
          <View style={styles.streakRow}>
            <View style={[styles.streakBox, { backgroundColor: "#f59e0b22", borderColor: "#f59e0b55" }]}>
              <Text style={styles.streakEmoji}>🔥</Text>
              <Text style={[styles.streakNum, { color: "#f59e0b" }]}>{stats.streak}</Text>
              <Text style={[styles.streakLabel, { color: c.mutedForeground }]}>
                {t.streakLabel(stats.streak)}
              </Text>
            </View>
            <View style={styles.todayGrid}>
              <TodayStat label={t.todayStat} value={stats.todayTotal} color={c.foreground} c={c} />
              <TodayStat label={t.rememberedStat} value={stats.todayRemember} color={c.today} c={c} />
              <TodayStat label={t.forgotStat} value={stats.todayForget} color={c.overdue} c={c} />
            </View>
          </View>

          <View style={[styles.uniqueRow, { borderTopColor: c.border }]}>
            <View style={[styles.uniqueBox, { backgroundColor: c.background, borderColor: c.border }]}>
              <Text style={[styles.todayNum, { color: c.primary }]}>{stats.uniqueWords}</Text>
              <Text style={[styles.todayLabel, { color: c.mutedForeground }]}>{t.uniqueWords}</Text>
              <Text style={[styles.todaySublabel, { color: c.mutedForeground }]}>{t.onAnswerSide}</Text>
            </View>
          </View>

          <View style={[styles.section, { borderTopColor: c.border }]}>
            <Text style={[styles.sectionTitle, { color: c.mutedForeground }]}>{t.allTime}</Text>
            <View style={styles.todayGrid}>
              <TodayStat label={t.totalReviews} value={stats.allTimeSolutions} color={c.foreground} c={c} />
              <TodayStat label={t.forgotStat} value={stats.allTimeForgets} color={c.overdue} c={c} />
            </View>
          </View>

          <View style={[styles.section, { borderTopColor: c.border }]}>
            <Text style={[styles.sectionTitle, { color: c.mutedForeground }]}>{t.cardLevels}</Text>
            {t.levelLabels.map((label, i) => (
              <LevelRow key={i} label={label} count={stats.levels[i]} max={stats.maxLevel} color={LEVEL_COLORS[i]} c={c} />
            ))}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

function TodayStat({ label, value, color, c, sublabel }: { label: string; value: number; color: string; c: ReturnType<typeof useColors>; sublabel?: string }) {
  return (
    <View style={[styles.todayStat, { backgroundColor: c.background, borderColor: c.border }]}>
      <Text style={[styles.todayNum, { color }]}>{value}</Text>
      <Text style={[styles.todayLabel, { color: c.mutedForeground }]}>{label}</Text>
      {sublabel ? <Text style={[styles.todaySublabel, { color: c.mutedForeground }]}>{sublabel}</Text> : null}
    </View>
  );
}

function LevelRow({ label, count, max, color, c }: { label: string; count: number; max: number; color: string; c: ReturnType<typeof useColors> }) {
  const pct = max > 0 ? count / max : 0;
  return (
    <View style={styles.levelRow}>
      <Text style={[styles.levelLabel, { color: c.mutedForeground }]}>{label}</Text>
      <View style={[styles.barBg, { backgroundColor: c.muted }]}>
        <View style={[styles.barFill, { backgroundColor: color, width: `${Math.max(pct * 100, count > 0 ? 4 : 0)}%` }]} />
      </View>
      <Text style={[styles.levelCount, { color }]}>{count}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)" },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 12, paddingHorizontal: 20, maxHeight: "80%" },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: "center", marginBottom: 16 },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 20 },
  title: { fontFamily: "Inter_700Bold", fontSize: 22, letterSpacing: -0.5 },
  closeBtn: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  streakRow: { flexDirection: "row", gap: 12, marginBottom: 4 },
  streakBox: { flex: 1, borderRadius: 18, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingVertical: 20, gap: 4 },
  streakEmoji: { fontSize: 28 },
  streakNum: { fontFamily: "Inter_700Bold", fontSize: 36, letterSpacing: -1, lineHeight: 40 },
  streakLabel: { fontFamily: "Inter_500Medium", fontSize: 12, letterSpacing: 0.2 },
  todayGrid: { flex: 1, gap: 8 },
  todayStat: { flex: 1, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingVertical: 10 },
  todayNum: { fontFamily: "Inter_700Bold", fontSize: 22, letterSpacing: -0.5 },
  todayLabel: { fontFamily: "Inter_500Medium", fontSize: 11, letterSpacing: 0.2 },
  todaySublabel: { fontFamily: "Inter_400Regular", fontSize: 9, letterSpacing: 0.1, textAlign: "center", marginTop: 1 },
  uniqueRow: { marginTop: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  uniqueBox: { borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingVertical: 14 },
  section: { marginTop: 20, paddingTop: 20, borderTopWidth: StyleSheet.hairlineWidth, gap: 10 },
  sectionTitle: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 1, textTransform: "uppercase", marginBottom: 4 },
  levelRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  levelLabel: { fontFamily: "Inter_500Medium", fontSize: 12, width: 62 },
  barBg: { flex: 1, height: 8, borderRadius: 4, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: 4 },
  levelCount: { fontFamily: "Inter_700Bold", fontSize: 13, width: 28, textAlign: "right" },
});
