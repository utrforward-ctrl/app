import { Icon } from "@/components/Icon";
import { requestAudioPlay, useCards } from "@/contexts/CardsContext";
import { useColors } from "@/hooks/useColors";
import { useTranslations } from "@/hooks/useTranslations";
import { extractServerAudioUrls, resolveAudioUrl } from "@/utils/audioCardUtils";
import { startOfTomorrow } from "@/utils/dateUtils";
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import { AppState, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type QueueItem = {
  cardIndex: number;
  side: "front" | "back";
  url: string;
};

type PlayerStatus = "loading" | "playing" | "paused" | "error" | "done";

// Один активный AudioPlayer на сессию, источник меняется через replace().
// Два известных подхода падали на середине длинной колоды (звук пропадал,
// карточки пролистывались быстро без звука): (а) новый плеер на каждый файл —
// плееры накапливались и все новые падали с ошибкой; (б) один плеер + replace —
// после первой же ошибки плеер входил в персистентное error-состояние, и каждый
// следующий replace+play падал по 500 мс до конца колоды.
// Теперь: один плеер, НО после ошибки файла плеер пересоздаётся с нуля и текущий
// файл ретраится ОДИН раз; если рет라이 тоже упал — skip на следующий файл;
// после 3 подряд упавших файлов автолистание стопорится, показывается notice
// с кнопкой повтора — колода больше не пролистывается молча. Плюс вотчдог
// зависшего файла (не срабатывает, пока приложение в фоне).
export default function AudioSession() {
  const c = useColors();
  const t = useTranslations();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ ids?: string; label?: string; due?: string }>();
  const { cards, synced } = useCards();

  // Фикс 24.12: очередь больше не жёстко привязана к id из параметров — при
  // самолечении (ниже) список может сокращаться, и прогресс/перемотка должны
  // считать по актуальному списку.
  const [effectiveIds, setEffectiveIds] = useState<string[]>(() =>
    (params.ids ?? "").split(",").filter(Boolean),
  );
  const idList = effectiveIds;
  const sessionCards = idList
    .map((id) => cards.find((card) => card.id === id))
    .filter(Boolean) as typeof cards;

  const queueRef = useRef<QueueItem[]>([]);
  const [playIndex, setPlayIndex] = useState(0);
  const [playerStatus, setPlayerStatus] = useState<PlayerStatus>("loading");
  const [limitNotice, setLimitNotice] = useState(false);

  const playerRef = useRef<AudioPlayer | null>(null);
  const listenerSubRef = useRef<{ remove: () => void } | null>(null);
  const generationRef = useRef(0);
  const mountedRef = useRef(true);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const watchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const playerStatusRef = useRef<PlayerStatus>("loading");
  const playIndexRef = useRef(0);
  const handledRef = useRef(false); // текущий файл уже дослушан/упал — не реагируем повторно
  const endedRef = useRef(false); // текущий файл уже доиграл (пауза попала в зазор между файлами)
  const retriedRef = useRef(false); // текущий файл уже ретраился один раз на свежем плеере
  const consecFailsRef = useRef(0); // подряд упавших файлов подряд

  useEffect(() => { playerStatusRef.current = playerStatus; }, [playerStatus]);
  useEffect(() => { playIndexRef.current = playIndex; }, [playIndex]);

  const playItemRef = useRef<(idx: number) => Promise<void>>(async () => {});
  const failRef = useRef<(idx: number) => void>(() => {});

  const clearTimer = () => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
  };
  const clearWatchdog = () => {
    if (watchdogRef.current) { clearTimeout(watchdogRef.current); watchdogRef.current = null; }
  };
  // Страховка от зависшего плеера: если долго нет ни ошибки, ни didJustFinish —
  // считаем файл упавшим (с ретраем). В фоне (AppState != active) не трогаем
  // очередь — плеер мог просто не присылать статусы.
  const armWatchdog = (ms: number) => {
    clearWatchdog();
    watchdogRef.current = setTimeout(() => {
      if (!mountedRef.current || handledRef.current) return;
      if (playerStatusRef.current !== "playing") return;
      if (AppState.currentState !== "active") {
        armWatchdog(30000);
        return;
      }
      console.warn("Audio session watchdog: no playback event, treating as failure", playIndexRef.current);
      failRef.current(playIndexRef.current);
    }, ms);
  };

  const disposePlayer = () => {
    if (listenerSubRef.current) {
      try { listenerSubRef.current.remove(); } catch { /* noop */ }
      listenerSubRef.current = null;
    }
    if (playerRef.current) {
      try { playerRef.current.remove(); } catch { /* noop */ }
      playerRef.current = null;
    }
  };

  const attachListener = (player: AudioPlayer) => {
    const sub = player.addListener("playbackStatusUpdate", (s) => {
      if (!mountedRef.current) return;
      if (s.error) {
        failRef.current(playIndexRef.current);
        return;
      }
      if (!s.isLoaded) return;
      consecFailsRef.current = 0; // файл загрузился и играет — счётчик подряд-ошибок сбрасываем
      if (s.duration > 0 && !s.didJustFinish) armWatchdog(s.duration * 1000 + 15000);
      if (!s.didJustFinish) return;
      endedRef.current = true;
      if (playerStatusRef.current === "paused" || playerStatusRef.current === "error") return; // пауза в зазоре: resume пойдёт на следующий файл
      if (handledRef.current) return;
      handledRef.current = true;
      clearWatchdog();
      const gapMs = s.duration > 0 ? s.duration * 1000 : 2000;
      timerRef.current = setTimeout(() => {
        playItemRef.current(playIndexRef.current + 1);
      }, gapMs);
    });
    listenerSubRef.current = sub;
  };

  // Гарантированно один активный плеер: старый всегда удаляется перед созданием нового.
  const ensurePlayer = (): AudioPlayer => {
    if (playerRef.current) return playerRef.current;
    const player = createAudioPlayer();
    playerRef.current = player;
    attachListener(player);
    return player;
  };

  useEffect(() => {
    failRef.current = (idx: number) => {
      if (!mountedRef.current) return;
      if (handledRef.current) return;
      handledRef.current = true;
      clearTimer();
      clearWatchdog();
      console.warn("Audio session playback failed", idx);
      // Пересоздаём плеер: после ошибки старый экземпляр может быть в
      // персистентном error-состоянии и валить все следующие файлы.
      disposePlayer();
      ensurePlayer();
      if (!retriedRef.current) {
        // первый отказ файла — один ретай того же файла на свежем плеере
        retriedRef.current = true;
        timerRef.current = setTimeout(() => {
          playItemRef.current(idx);
        }, 800);
        return;
      }
      retriedRef.current = false;
      consecFailsRef.current += 1;
      if (consecFailsRef.current >= 3) {
        // 3 файла подряд не загрузились (сеть/хранилище) — стопорим
        // автолистание, чтобы не пролистать всю колоду молча; ждём пользователя.
        playerStatusRef.current = "error";
        setPlayerStatus("error");
        return;
      }
      timerRef.current = setTimeout(() => playItemRef.current(idx + 1), 500);
    };
  });

  useEffect(() => {
    playItemRef.current = async (idx: number) => {
      if (!mountedRef.current) return;
      const q = queueRef.current;
      if (idx >= q.length) {
        clearTimer();
        clearWatchdog();
        playerStatusRef.current = "done";
        setPlayerStatus("done");
        return;
      }
      clearTimer();
      handledRef.current = false;
      endedRef.current = false;
      retriedRef.current = false;
      const generation = generationRef.current;
      setPlayIndex(idx);
      playIndexRef.current = idx;
      setPlayerStatus("playing");
      playerStatusRef.current = "playing";
      const item = q[idx];
      let allowed: "ok" | "denied" | "unknown" = "unknown";
      try {
        allowed = await requestAudioPlay(item.url);
      } catch {
        allowed = "unknown";
      }
      if (!mountedRef.current || generation !== generationRef.current) return;
      if (playIndexRef.current !== idx) return; // пока ждали ответ лимита, пункт уже сменился (skip/stop)
      if (allowed === "denied") {
        setLimitNotice(true);
        timerRef.current = setTimeout(() => {
          setLimitNotice(false);
          playItemRef.current(idx + 1);
        }, 2000);
        return;
      }
      const player = ensurePlayer();
      try {
        player.pause();
        player.replace({ uri: resolveAudioUrl(item.url) });
        armWatchdog(60000);
        await player.play();
      } catch (error) {
        console.warn("Audio session playback failed", error);
        if (!mountedRef.current || generation !== generationRef.current) return;
        failRef.current(idx);
      }
    };
  });

  useEffect(() => {
    mountedRef.current = true;
    const q: QueueItem[] = [];
    sessionCards.forEach((card, cardIndex) => {
      extractServerAudioUrls(card.front).forEach((url) => q.push({ cardIndex, side: "front", url }));
      extractServerAudioUrls(card.back).forEach((url) => q.push({ cardIndex, side: "back", url }));
    });
    queueRef.current = q;

    ensurePlayer();
    void setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });

    const timer = setTimeout(() => {
      if (q.length === 0) {
        playerStatusRef.current = "done";
        setPlayerStatus("done");
      } else {
        playItemRef.current(0);
      }
    }, 300);

    return () => {
      mountedRef.current = false;
      generationRef.current++;
      clearTimeout(timer);
      clearTimer();
      clearWatchdog();
      disposePlayer();
    };
  }, []);

  // Фикс 24.12: самолечение очереди «Аудио на сегодня». Очередь id приходит из
  // главного экрана при клике; если в тот момент данные были из устаревшего
  // кэша (или карточку параллельно решили на другом устройстве), после первой
  // синхронизации выбрасываем карточки, которые уже не входят в окно
  // «сегодня» (reviewAt >= начала завтрашнего дня) или удалённые, и
  // пересобираем очередь воспроизведения.
  const healedRef = useRef(false);
  useEffect(() => {
    if (params.due !== "1" || healedRef.current || !synced) return;
    healedRef.current = true;
    const horizon = startOfTomorrow(Date.now());
    const stillDue = new Set(
      cards.filter((cd) => cd.reviewAt < horizon).map((cd) => cd.id),
    );
    const nextIds = idList.filter((id) => stillDue.has(id));
    if (nextIds.length === idList.length) return;
    const nextCards = nextIds
      .map((id) => cards.find((cd) => cd.id === id))
      .filter(Boolean) as typeof cards;
    const q: QueueItem[] = [];
    nextCards.forEach((card, cardIndex) => {
      extractServerAudioUrls(card.front).forEach((url) => q.push({ cardIndex, side: "front", url }));
      extractServerAudioUrls(card.back).forEach((url) => q.push({ cardIndex, side: "back", url }));
    });
    setEffectiveIds(nextIds);
    generationRef.current++;
    clearTimer();
    clearWatchdog();
    handledRef.current = true; // гасим события старого файла
    try { playerRef.current?.pause(); } catch { /* noop */ }
    queueRef.current = q;
    if (q.length === 0) {
      playerStatusRef.current = "done";
      setPlayerStatus("done");
      return;
    }
    const idx = Math.min(playIndexRef.current, q.length - 1);
    consecFailsRef.current = 0;
    setPlayIndex(idx);
    playIndexRef.current = idx;
    playItemRef.current(idx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.due, synced]);

  // Ретрай из error-состояния: сброс счётчиков, свежий плеер, тот же файл.
  const handleRetry = () => {
    consecFailsRef.current = 0;
    retriedRef.current = false;
    clearTimer();
    clearWatchdog();
    disposePlayer();
    ensurePlayer();
    playItemRef.current(playIndexRef.current);
  };

  // Пауза/продолжение как на сайте: пауза держит позицию в файле, продолжение
  // играет файл С МЕСТА ПАУЗЫ; если пауза попала в зазор между файлами —
  // продолжаем со следующего файла. Из error — ручной повтор текущего файла.
  const handlePauseResume = () => {
    if (playerStatus === "error") {
      handleRetry();
      return;
    }
    if (playerStatus === "playing") {
      clearTimer();
      clearWatchdog();
      playerRef.current?.pause();
      playerStatusRef.current = "paused";
      setPlayerStatus("paused");
    } else if (playerStatus === "paused") {
      if (endedRef.current) {
        playItemRef.current(playIndexRef.current + 1);
        return;
      }
      playerStatusRef.current = "playing";
      setPlayerStatus("playing");
      try {
        armWatchdog(60000);
        void playerRef.current?.play();
      } catch (error) {
        console.warn("Audio session resume failed", error);
        failRef.current(playIndexRef.current);
      }
    }
  };

  // Перемотка на соседнюю карточку (как стрелки в мини-плеере на сайте).
  const skipToCard = (delta: number) => {
    const q = queueRef.current;
    if (!q.length) return;
    const curCard = q[playIndexRef.current]?.cardIndex;
    if (curCard == null) return;
    const target = curCard + delta;
    if (target < 0 || target >= sessionCards.length) return;
    const idx = q.findIndex((x) => x.cardIndex === target);
    if (idx < 0) return;
    consecFailsRef.current = 0;
    clearTimer();
    clearWatchdog();
    handledRef.current = true; // гасим события от старого файла
    try { playerRef.current?.pause(); } catch { /* noop */ }
    playItemRef.current(idx);
  };

  const handleStop = () => {
    generationRef.current++;
    clearTimer();
    clearWatchdog();
    disposePlayer();
    router.replace("/");
  };

  const currentItem = queueRef.current[playIndex];
  const currentCardIdx = currentItem?.cardIndex ?? 0;
  const progress = sessionCards.length > 0 ? (currentCardIdx + 1) / sessionCards.length : 0;
  const isPlaying = playerStatus === "playing";
  const webPad = Platform.OS === "web" ? 67 : 0;
  const audioColor = c.audio;

  if (playerStatus === "done") {
    return (
      <View style={[styles.root, { backgroundColor: c.background }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={[styles.doneWrap, { paddingTop: insets.top + webPad + 20, paddingBottom: insets.bottom + 24 }]}>
          <View style={[styles.doneIcon, { backgroundColor: audioColor + "22" }]}>
            <Icon name="check-circle" size={36} color={audioColor} />
          </View>
          <Text style={[styles.doneTitle, { color: c.foreground }]}>{t.done}</Text>
          <Text style={[styles.doneSub, { color: c.mutedForeground }]}>
            {t.audioCardsDone(sessionCards.length)}
          </Text>
          <Pressable
            onPress={() => router.replace("/")}
            style={({ pressed }) => [styles.doneBtn, { backgroundColor: audioColor, opacity: pressed ? 0.85 : 1 }]}
          >
            <Icon name="chevron-left" size={16} color="#fff" />
            <Text style={[styles.doneBtnText, { color: "#fff" }]}>{t.goHome}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={[styles.inner, { paddingTop: insets.top + webPad + 12, paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.titleRow}>
          <Icon name="volume-2" size={18} color={audioColor} />
          <Text style={[styles.titleText, { color: c.foreground }]}>{t.audioPlayback}</Text>
        </View>

        <View style={styles.progressSection}>
          <View style={[styles.progressTrack, { backgroundColor: c.muted }]}>
            <View
              style={[styles.progressFill, { width: `${Math.round(progress * 100)}%` as `${number}%`, backgroundColor: audioColor }]}
            />
          </View>
          <Text style={[styles.progressLabel, { color: c.mutedForeground }]}>
            {t.cardProgress(currentCardIdx + 1, sessionCards.length)}
          </Text>
        </View>

        <View style={[styles.cardBox, { backgroundColor: c.card, borderColor: c.border }]}>
          <View style={[styles.sidePill, { backgroundColor: audioColor + "1a" }]}>
            <Icon name={currentItem?.side === "front" ? "layers" : "check-circle"} size={14} color={audioColor} />
            <Text style={[styles.sidePillText, { color: audioColor }]}>
              {currentItem?.side === "front" ? t.question : t.answer}
            </Text>
          </View>

          {isPlaying ? (
            <View style={styles.waveRow}>
              {[0.45, 0.8, 1, 0.65, 0.9, 0.5, 0.75].map((h, i) => (
                <View key={i} style={[styles.waveBar, { height: 34 * h, backgroundColor: audioColor + "bb" }]} />
              ))}
            </View>
          ) : (
            <View style={[styles.pauseBadge, { backgroundColor: c.muted }]}>
              <Icon name={playerStatus === "error" ? "alert-circle" : "pause"} size={13} color={playerStatus === "error" ? "#ff4444" : c.mutedForeground} />
              <Text style={[styles.pauseText, { color: playerStatus === "error" ? "#ff4444" : c.mutedForeground }]}>
                {playerStatus === "loading" ? t.loadingEllipsis : playerStatus === "error" ? (t.audioLoadError ?? "Audio error") : t.pause}
              </Text>
            </View>
          )}
        </View>

        {limitNotice ? (
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: "#ff4444", textAlign: "center" }}>
            {t.audioLimit}
          </Text>
        ) : null}

        {playerStatus === "error" ? (
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: "#ff4444", textAlign: "center", paddingHorizontal: 16 }}>
            {t.audioLoadError ?? "Failed to load audio. Check your connection."}
          </Text>
        ) : null}

        <View style={styles.controlsRow}>
          <Pressable
            onPress={() => skipToCard(-1)}
            disabled={playerStatus === "loading"}
            accessibilityLabel="prev card"
            style={({ pressed }) => [
              styles.skipBtn,
              { backgroundColor: c.muted, borderColor: c.border, opacity: playerStatus === "loading" ? 0.5 : pressed ? 0.75 : 1 },
            ]}
          >
            <Icon name="chevron-left" size={26} color={c.mutedForeground} />
          </Pressable>
          <Pressable
            onPress={handlePauseResume}
            disabled={playerStatus === "loading"}
            accessibilityLabel={playerStatus === "error" ? "retry" : "play/pause"}
            style={({ pressed }) => [
              styles.playBtn,
              { backgroundColor: audioColor, opacity: playerStatus === "loading" ? 0.5 : pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.94 : 1 }] },
            ]}
          >
            <Icon name={isPlaying ? "pause" : "play"} size={30} color="#fff" />
          </Pressable>
          <Pressable
            onPress={() => skipToCard(1)}
            disabled={playerStatus === "loading"}
            accessibilityLabel="next card"
            style={({ pressed }) => [
              styles.skipBtn,
              { backgroundColor: c.muted, borderColor: c.border, opacity: playerStatus === "loading" ? 0.5 : pressed ? 0.75 : 1 },
            ]}
          >
            <Icon name="chevron-right" size={26} color={c.mutedForeground} />
          </Pressable>
          <Pressable
            onPress={handleStop}
            style={({ pressed }) => [styles.stopBtn, { backgroundColor: c.muted, borderColor: c.border, opacity: pressed ? 0.75 : 1 }]}
          >
            <Icon name="square" size={22} color={c.mutedForeground} />
          </Pressable>
        </View>

        <Text style={[styles.deckLabel, { color: c.mutedForeground }]}>
          {params.label ?? t.audioSession}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  inner: { flex: 1, paddingHorizontal: 28, gap: 28, alignItems: "center", justifyContent: "center" },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  titleText: { fontFamily: "Inter_600SemiBold", fontSize: 17, letterSpacing: -0.3 },
  progressSection: { width: "100%", gap: 8 },
  progressTrack: { width: "100%", height: 6, borderRadius: 3, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 3 },
  progressLabel: { fontFamily: "Inter_400Regular", fontSize: 12, textAlign: "center", letterSpacing: 0.2 },
  cardBox: { width: "100%", borderRadius: 24, borderWidth: 1, padding: 28, alignItems: "center", gap: 18 },
  sidePill: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999 },
  sidePillText: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  waveRow: { flexDirection: "row", alignItems: "center", gap: 5, height: 40 },
  waveBar: { width: 5, borderRadius: 3 },
  pauseBadge: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999 },
  pauseText: { fontFamily: "Inter_500Medium", fontSize: 13 },
  controlsRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  playBtn: { width: 76, height: 76, borderRadius: 38, alignItems: "center", justifyContent: "center", shadowColor: "#0ea5e9", shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  skipBtn: { width: 54, height: 54, borderRadius: 27, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  stopBtn: { width: 54, height: 54, borderRadius: 27, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  deckLabel: { fontFamily: "Inter_400Regular", fontSize: 12, textAlign: "center" },
  doneWrap: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, paddingHorizontal: 24 },
  doneIcon: { width: 76, height: 76, borderRadius: 38, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  doneTitle: { fontFamily: "Inter_700Bold", fontSize: 26, letterSpacing: -0.5 },
  doneSub: { fontFamily: "Inter_400Regular", fontSize: 14, textAlign: "center" },
  doneBtn: { marginTop: 8, height: 48, paddingHorizontal: 24, borderRadius: 14, flexDirection: "row", alignItems: "center", gap: 6 },
  doneBtnText: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
});
