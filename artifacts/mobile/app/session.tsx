import { Icon } from "@/components/Icon";
import { FlipCard } from "@/components/FlipCard";
import { useCards } from "@/contexts/CardsContext";
import { useSettings } from "@/contexts/SettingsContext";
import { useColors } from "@/hooks/useColors";
import { useTranslations } from "@/hooks/useTranslations";
import { applyForget, applyManual, applyRemember } from "@/utils/srsUtils";
import { hasContent } from "@/utils/cardContent";
import { startOfTomorrow } from "@/utils/dateUtils";
import * as Haptics from "expo-haptics";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  BackHandler,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function Session() {
  const c = useColors();
  const t = useTranslations();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    ids?: string;
    label?: string;
    isNew?: string;
    isBrowse?: string;
    due?: string;
  }>();

  const idListParam = useMemo(
    () => (params.ids ?? "").split(",").filter(Boolean),
    [params.ids],
  );
  // Очередь сессии — состояние: «Не помню» переносит карточку в конец очереди.
  const [idList, setIdList] = useState<string[]>(() => idListParam);
  const label = params.label ?? t.sessionDefault;
  const isNewFlow = params.isNew === "1";
  const isBrowseMode = params.isBrowse === "1";
  const isDueFlow = params.due === "1";

  const { cards, updateCard, deleteCard, recordReviewDay, synced } = useCards();
  const { mirrorMode, setMirrorMode } = useSettings();
  const mirrorUsedRef = useRef(false);
  // «Помню» учитывается один раз за сессию; «Не помню» возвращает карточку в конец сессии (тоже один раз).
  const rememberedRef = useRef<Set<string>>(new Set());
  const requeuedRef = useRef<Set<string>>(new Set());
  const [blockedToast, setBlockedToast] = useState(false);
  const [repeatToast, setRepeatToast] = useState(false);
  const [emptyToast, setEmptyToast] = useState(false);
  const showBlocked = useCallback(() => {
    setBlockedToast(true);
    setRepeatToast(false);
  }, []);
  const hideBlocked = useCallback(() => {
    setBlockedToast(false);
    setRepeatToast(false);
    setEmptyToast(false);
  }, []);
  // Аудит 19.12: «Помню»/«Готово» на пустой карточке не работают — показываем подсказку.
  const showEmpty = useCallback(() => {
    setBlockedToast(false);
    setRepeatToast(false);
    setEmptyToast(true);
  }, []);

  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [manualMode, setManualMode] = useState(false);
  const [done, setDone] = useState(false);
  const [sessionStats, setSessionStats] = useState({ forget: 0, remember: 0, manual: 0, viewed: 0 });

  // Фикс 24.12: самолечение очереди «На сегодня»/«Просроченные».
  // Очередь id замораживается при входе в сессию; если при клике данные были из
  // устаревшего кэша (или карточку параллельно решили на другом устройстве),
  // после первой синхронизации убираем из очереди «призраков» — карточки,
  // которые уже не входят в окно «сегодня» (reviewAt >= начала завтрашнего дня).
  const queueHealedRef = useRef(false);
  useEffect(() => {
    if (!isDueFlow || queueHealedRef.current || !synced) return;
    // Фикс 29.12: самолечение очереди только до первого ответа. Раньше при
    // синхронизации посреди сессии индекс откатывался назад, и уже решённые
    // карточки показывались повторно.
    if (index > 0) { queueHealedRef.current = true; return; }
    queueHealedRef.current = true;
    const horizon = startOfTomorrow(Date.now());
    const filtered = idList.filter((id) => {
      const cd = cards.find((item) => item.id === id);
      return cd ? cd.reviewAt < horizon : false;
    });
    if (filtered.length === idList.length) return;
    if (filtered.length === 0) {
      setIdList([]);
      setDone(true);
      return;
    }
    setIdList(filtered);
    setIndex((i) => Math.min(i, filtered.length - 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDueFlow, synced]);

  const cardId = idList[index];
  const card = cards.find((c) => c.id === cardId);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [endEditingSignal, setEndEditingSignal] = useState(0);
  const editing = editingCardId === cardId && editingCardId !== null;
  const handleEditingChange = useCallback((next: boolean) => {
    setEditingCardId(current => next ? cardId : current === cardId ? null : current);
  }, [cardId]);
  const finishEditing = useCallback(() => {
    setEditingCardId(null);
    setEndEditingSignal(signal => signal + 1);
    Keyboard.dismiss();
  }, []);

  useEffect(() => {
    if (!editing || Platform.OS === "web") return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      finishEditing();
      return true;
    });
    return () => subscription.remove();
  }, [editing, finishEditing]);

  useEffect(() => {
    setFlipped(false);
    setManualMode(false);
  }, [index]);

  // Аудит 19.12: если пользователь ушёл из редактора новой карточки, ничего не введя,
  // пустая карточка удаляется — её нет в колоде и после перезапуска.
  const cleanupRef = useRef<{ id: string; empty: boolean } | null>(null);
  cleanupRef.current = isNewFlow && card ? { id: card.id, empty: !hasContent(card) } : null;
  useEffect(() => {
    if (!isNewFlow) return;
    return () => {
      const st = cleanupRef.current;
      if (st?.empty) deleteCard(st.id);
    };
  }, [isNewFlow, deleteCard]);

  if (!card) {
    return (
      <View style={[styles.root, { backgroundColor: c.background }]}>
        <Stack.Screen options={{ title: label, headerShown: false }} />
        <View style={[styles.emptyWrap, { paddingTop: insets.top + (Platform.OS === "web" ? 67 : 20) }]}>
          <Text style={[styles.emptyTitle, { color: c.foreground }]}>{t.cardNotFound}</Text>
          <Pressable
            onPress={() => router.dismissAll()}
            style={[styles.btn, { backgroundColor: c.primary }]}
          >
            <Text style={[styles.btnText, { color: c.primaryForeground }]}>{t.goHome}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (isNewFlow && mirrorMode) {
    return (
      <View style={[styles.root, { backgroundColor: c.background }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={[styles.emptyWrap, { paddingTop: insets.top + (Platform.OS === "web" ? 67 : 20) }]}>
          <Text style={[styles.mirrorHint, { color: c.foreground }]}>{t.mirrorReadonlyHint}</Text>
          <Pressable
            onPress={() => router.dismissAll()}
            style={[styles.btn, { backgroundColor: c.primary }]}
          >
            <Text style={[styles.btnText, { color: c.primaryForeground }]}>{t.goHome}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const goNext = () => {
    hideBlocked();
    Keyboard.dismiss();
    setEditingCardId(null);
    if (index + 1 >= idList.length) {
      if (isBrowseMode || mirrorMode || mirrorUsedRef.current) {
        setDone(true);
      } else {
        if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        router.dismissAll();
      }
    } else {
      setIndex(index + 1);
    }
  };

  const handleRemember = () => {
    if (isNewFlow && !hasContent(card)) { showEmpty(); return; }
    if (rememberedRef.current.has(card.id)) {
      // Повторное «Помню» в той же сессии прогресс не меняет.
      setRepeatToast(true);
      setBlockedToast(false);
      return;
    }
    rememberedRef.current.add(card.id);
    if (mirrorMode) mirrorUsedRef.current = true;
    if (!isBrowseMode && !mirrorMode) { updateCard(card.id, applyRemember(card)); recordReviewDay(); }
    setSessionStats(s => ({ ...s, remember: s.remember + 1 }));
    if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    goNext();
  };

  const handleForget = () => {
    if (mirrorMode) mirrorUsedRef.current = true;
    if (!isBrowseMode && !mirrorMode) { updateCard(card.id, applyForget(card)); recordReviewDay(); }
    setSessionStats(s => ({ ...s, forget: s.forget + 1 }));
    if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    if (!isBrowseMode && !mirrorMode && !isNewFlow && !requeuedRef.current.has(card.id)) {
      // «Не помню»: карточка переносится в конец этой же сессии и показывается в конце (один раз за сессию).
      requeuedRef.current.add(card.id);
      setIdList(q => [...q, card.id]);
      setIndex(i => i + 1);
      return;
    }
    goNext();
  };

  const handleManualMode = () => {
    hideBlocked();
    if (!flipped) setFlipped(true);
    setManualMode(true);
  };

  const handleManualSave = () => {
    if (isNewFlow && !hasContent(card)) { showEmpty(); return; }
    updateCard(card.id, applyManual(card));
    recordReviewDay();
    setSessionStats(s => ({ ...s, manual: s.manual + 1 }));
    if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    goNext();
  };

  const handleSkip = () => goNext();
  const handleViewed = () => {
    if (mirrorMode) mirrorUsedRef.current = true;
    if (isBrowseMode || mirrorMode) setSessionStats(s => ({ ...s, viewed: s.viewed + 1 }));
    goNext();
  };

  const handleDelete = () => {
    hideBlocked();
    const doDelete = () => { deleteCard(card.id); goNext(); };
    if (Platform.OS === "web") {
      if (confirm(t.deleteCardConfirm)) doDelete();
    } else {
      Alert.alert(
        t.deleteCardTitle,
        t.deleteCardMessage,
        [
          { text: t.cancel, style: "cancel" },
          { text: t.deleteAction, style: "destructive", onPress: doDelete },
        ],
      );
    }
  };

  if (done) {
    const total = sessionStats.forget + sessionStats.remember + sessionStats.manual + sessionStats.viewed;
    return (
      <View style={[styles.root, { backgroundColor: c.background }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={[styles.doneWrap, { paddingTop: insets.top + (Platform.OS === "web" ? 67 : 20) + 16, paddingBottom: insets.bottom + 24 }]}>
          <View style={[styles.doneIcon, { backgroundColor: c.primary + "22" }]}>
            <Icon name="check-circle" size={32} color={c.primary} />
          </View>
          <Text style={[styles.doneTitle, { color: c.foreground }]}>{t.done}</Text>
          <Text style={[styles.doneSub, { color: c.mutedForeground }]}>{t.deckCompleted(label)}</Text>
          {total > 0 && (
            <View style={[styles.statsCard, { backgroundColor: c.card, borderColor: c.border }]}>
              <Text style={[styles.statsHeading, { color: c.mutedForeground }]}>{t.sessionResults}</Text>
              <StatRow label={t.forgot} value={sessionStats.forget} color="#dc2626" c={c} />
              <StatRow label={t.remembered} value={sessionStats.remember} color={c.primary} c={c} />
              <StatRow label={t.manual} value={sessionStats.manual} color={c.mutedForeground} c={c} />
              <StatRow label={t.viewed} value={sessionStats.viewed} color={c.mutedForeground} c={c} />
            </View>
          )}
          <Pressable
            onPress={() => router.dismissAll()}
            style={({ pressed }) => [styles.doneBtn, { backgroundColor: c.primary, opacity: pressed ? 0.85 : 1 }]}
          >
            <Icon name="chevron-left" size={16} color={c.primaryForeground} />
            <Text style={[styles.doneBtnText, { color: c.primaryForeground }]}>{t.goHome}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const webPad = Platform.OS === "web" ? 67 : 0;
  const isLast = index + 1 >= idList.length;
  const rememberCount = card.rememberCount ?? 0;
  const nextRememberLabel = t.scheduleLabel(rememberCount);

  const renderFooter = () => {
    if (isNewFlow && !flipped) {
      return (
        <Pressable
          onPress={() => { hideBlocked(); setFlipped(true); }}
          style={({ pressed }) => [styles.singleBtn, { backgroundColor: c.primary, opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
        >
          <Text style={[styles.singleBtnText, { color: c.primaryForeground }]}>{t.nextAnswer}</Text>
          <Icon name="arrow-right" size={18} color={c.primaryForeground} />
        </Pressable>
      );
    }

    if (manualMode) {
      return (
        <Pressable
          onPress={handleManualSave}
          style={({ pressed }) => [styles.singleBtn, { backgroundColor: c.primary, opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
        >
          <Icon name="check" size={18} color={c.primaryForeground} />
          <Text style={[styles.singleBtnText, { color: c.primaryForeground }]}>
            {isLast ? t.saveFinish : t.saveContinue}
          </Text>
        </Pressable>
      );
    }

    return (
      <View style={styles.srsColumn}>
        <View style={styles.srsRow}>
          {isNewFlow ? (
            <Pressable
              onPress={handleSkip}
              style={({ pressed }) => [styles.srsBtn, styles.srsBtnSkip, { borderColor: c.border, backgroundColor: c.muted, opacity: pressed ? 0.8 : 1 }]}
            >
              <Text style={[styles.srsBtnLabel, { color: c.mutedForeground }]}>{t.skip}</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={handleForget}
              style={({ pressed }) => [styles.srsBtn, { borderColor: "#dc262644", backgroundColor: "#dc262614", opacity: pressed ? 0.8 : 1 }]}
            >
              <Icon name="x" size={16} color="#dc2626" />
              <Text style={[styles.srsBtnLabel, { color: "#dc2626" }]}>{t.forgot}</Text>
            </Pressable>
          )}

          <Pressable
            onPress={handleRemember}
            style={({ pressed }) => [styles.srsBtn, styles.srsBtnMain, { borderColor: c.primary + "66", backgroundColor: c.primary + "18", opacity: pressed ? 0.8 : 1 }]}
          >
            <Icon name="check" size={16} color={c.primary} />
            <Text style={[styles.srsBtnLabel, { color: c.primary }]}>{t.remembered}</Text>
            {!mirrorMode && (
              <Text style={[styles.srsBtnSub, { color: c.primary + "aa" }]}>{nextRememberLabel}</Text>
            )}
          </Pressable>

          <Pressable
            onPress={handleManualMode}
            style={({ pressed }) => [styles.srsBtn, { borderColor: c.border, backgroundColor: c.muted, opacity: pressed ? 0.8 : 1 }]}
          >
            <Icon name="clock" size={16} color={c.mutedForeground} />
            <Text style={[styles.srsBtnLabel, { color: c.mutedForeground }]}>{t.manual}</Text>
          </Pressable>
        </View>

        <View style={styles.viewedRow}>
          <Pressable
            onPress={() => {
              hideBlocked();
              Keyboard.dismiss();
              setEditingCardId(null);
              setIndex(i => Math.max(0, i - 1));
            }}
            disabled={index === 0}
            hitSlop={10}
            style={({ pressed }) => [
              styles.viewedBackBtn,
              { opacity: index === 0 ? 0.25 : pressed ? 0.5 : 1 },
            ]}
          >
            <Icon name="chevron-left" size={18} color={c.mutedForeground} />
          </Pressable>
          <Pressable onPress={handleViewed} style={({ pressed }) => [styles.viewedBtn, { opacity: pressed ? 0.5 : 1 }]}>
            <Icon name="skip-forward" size={13} color={c.mutedForeground} />
            <Text style={[styles.viewedBtnText, { color: c.mutedForeground }]}>
              {isLast ? t.viewedFinish : t.viewedNext}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + webPad + 4, backgroundColor: c.background, borderBottomColor: c.border }]}>
        <Pressable
          testID="session-back"
          onPress={() => { hideBlocked(); editing ? finishEditing() : router.dismissAll(); }}
          hitSlop={10}
          style={[styles.headerBtn, { backgroundColor: c.muted }]}
        >
          <Icon name="chevron-left" size={20} color={c.foreground} />
        </Pressable>
        <View style={styles.headerCenter}>
          <Text style={[styles.headerTitle, { color: c.foreground }]} numberOfLines={1}>{label}</Text>
          <Text style={[styles.headerSub, { color: c.mutedForeground }]}>{index + 1} / {idList.length}</Text>
          <Pressable
            testID="session-mode-badge"
            onPress={() => { hideBlocked(); setMirrorMode(!mirrorMode); }}
            onLongPress={() => Alert.alert(t.sectionMode, t.mirrorBadgeHint)}
            hitSlop={6}
            style={[styles.modeBadge, { backgroundColor: mirrorMode ? c.primary + "22" : c.muted, borderColor: mirrorMode ? c.primary + "55" : c.border }]}
          >
            <Icon name="layers" size={11} color={mirrorMode ? c.primary : c.mutedForeground} />
            <Text style={[styles.modeBadgeText, { color: mirrorMode ? c.primary : c.mutedForeground }]}>
              {mirrorMode ? t.modeMirror : t.modeNormal}
            </Text>
          </Pressable>
        </View>
        {mirrorMode ? (
          <View style={styles.headerBtn} />
        ) : (
          <Pressable onPress={handleDelete} hitSlop={10} style={[styles.headerBtn, { backgroundColor: c.muted }]}>
            <Icon name="trash-2" size={18} color={c.destructive} />
          </Pressable>
        )}
      </View>

      <KeyboardAvoidingView behavior="padding" style={styles.body} keyboardVerticalOffset={0}>
        <View style={styles.cardWrap}>
          <FlipCard
            key={card.id}
            endEditingSignal={endEditingSignal}
            onEditingChange={handleEditingChange}
            front={card.front}
            back={card.back}
            tags={card.tags}
            reviewAt={card.reviewAt}
            createdAt={card.createdAt}
            flipped={flipped}
            onFlip={(next) => { hideBlocked(); setFlipped(next); }}
            isNew={isNewFlow}
            showSchedule={manualMode}
            mirror={mirrorMode}
            onBlocked={showBlocked}
            onChangeFront={(v) => updateCard(card.id, { front: v })}
            onChangeBack={(v) => updateCard(card.id, { back: v })}
            onChangeTags={(v) => updateCard(card.id, { tags: v })}
            onChangeScenario={(v) => updateCard(card.id, { scenario: v || undefined })}
            scenario={card.scenario}
            onChangeReviewAt={(ms) => updateCard(card.id, { reviewAt: ms })}
          />
        </View>
        <View style={[styles.footer, { paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 16), backgroundColor: c.background, borderTopColor: c.border }]}>
          {renderFooter()}
        </View>
      </KeyboardAvoidingView>

      {blockedToast ? (
        <View style={[styles.blockedToast, { bottom: insets.bottom + 120, backgroundColor: c.card, borderColor: "#d97706" }]} pointerEvents="none">
          <Text style={[styles.blockedToastText, { color: "#d97706" }]}>{t.mirrorReadonlyHint}</Text>
        </View>
      ) : null}
      {repeatToast ? (
        <View style={[styles.blockedToast, { bottom: insets.bottom + 120, backgroundColor: c.card, borderColor: c.primary }]} pointerEvents="none">
          <Text style={[styles.blockedToastText, { color: c.foreground }]}>{t.rememberRepeatHint}</Text>
        </View>
      ) : null}
      {emptyToast ? (
        <View style={[styles.blockedToast, { bottom: insets.bottom + 120, backgroundColor: c.card, borderColor: "#d97706" }]} pointerEvents="none">
          <Text style={[styles.blockedToastText, { color: "#d97706" }]}>{t.emptyCardHint}</Text>
        </View>
      ) : null}
    </View>
  );
}

function StatRow({ label, value, color, c }: { label: string; value: number; color: string; c: ReturnType<typeof useColors> }) {
  return (
    <View style={statRowStyles.row}>
      <Text style={[statRowStyles.label, { color: c.foreground }]}>{label}</Text>
      <Text style={[statRowStyles.value, { color }]}>{value}</Text>
    </View>
  );
}
const statRowStyles = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 5 },
  label: { fontFamily: "Inter_500Medium", fontSize: 14 },
  value: { fontFamily: "Inter_700Bold", fontSize: 16, letterSpacing: -0.5 },
});

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingBottom: 10, gap: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  headerBtn: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  headerCenter: { flex: 1, alignItems: "center" },
  headerTitle: { fontFamily: "Inter_600SemiBold", fontSize: 15, letterSpacing: -0.2 },
  headerSub: { fontFamily: "Inter_500Medium", fontSize: 11, marginTop: 2, letterSpacing: 0.4 },
  body: { flex: 1 },
  cardWrap: { flex: 1, paddingHorizontal: 16, paddingTop: 16 },
  footer: { paddingHorizontal: 16, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  srsColumn: { gap: 4 },
  srsRow: { flexDirection: "row", gap: 8 },
  viewedRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 },
  viewedBackBtn: { padding: 6, borderRadius: 8 },
  viewedBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, paddingVertical: 6, flex: 1 },
  viewedBtnText: { fontFamily: "Inter_400Regular", fontSize: 12 },
  srsBtn: { flex: 1, paddingVertical: 12, borderRadius: 16, borderWidth: 1, alignItems: "center", justifyContent: "center", gap: 4 },
  srsBtnSkip: {},
  srsBtnMain: { flex: 1.4 },
  srsBtnLabel: { fontFamily: "Inter_600SemiBold", fontSize: 13, letterSpacing: -0.1 },
  srsBtnSub: { fontFamily: "Inter_400Regular", fontSize: 11 },
  singleBtn: { height: 52, borderRadius: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  singleBtnText: { fontFamily: "Inter_600SemiBold", fontSize: 16, letterSpacing: -0.2 },
  emptyWrap: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 24 },
  emptyTitle: { fontFamily: "Inter_600SemiBold", fontSize: 18 },
  btn: { height: 48, paddingHorizontal: 24, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  btnText: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  doneWrap: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, paddingHorizontal: 24 },
  doneIcon: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  doneTitle: { fontFamily: "Inter_700Bold", fontSize: 24, letterSpacing: -0.5 },
  doneSub: { fontFamily: "Inter_400Regular", fontSize: 14, textAlign: "center" },
  statsCard: { width: "100%", borderRadius: 20, borderWidth: 1, padding: 20, marginTop: 8, gap: 2 },
  statsHeading: { fontFamily: "Inter_600SemiBold", fontSize: 10, letterSpacing: 1, marginBottom: 8, textAlign: "center" },
  doneBtn: { marginTop: 8, height: 48, paddingHorizontal: 24, borderRadius: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  doneBtnText: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  modeBadge: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 5, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, borderWidth: 1 },
  modeBadgeText: { fontFamily: "Inter_600SemiBold", fontSize: 10, letterSpacing: 0.2 },
  mirrorHint: { fontFamily: "Inter_500Medium", fontSize: 15, textAlign: "center", lineHeight: 22 },
  blockedToast: { position: "absolute", left: 16, right: 16, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, alignItems: "center" },
  blockedToastText: { fontFamily: "Inter_500Medium", fontSize: 12, textAlign: "center", lineHeight: 16 },
});
