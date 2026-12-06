import { Icon } from "@/components/Icon";
import { requestAudioPlay, useCards } from "@/contexts/CardsContext";
import { useColors } from "@/hooks/useColors";
import { useTranslations } from "@/hooks/useTranslations";
import { extractServerAudioUrls, resolveAudioUrl } from "@/utils/audioCardUtils";
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type QueueItem = {
  cardIndex: number;
  side: "front" | "back";
  url: string;
};

type PlayerStatus = "loading" | "playing" | "paused" | "done";

export default function AudioSession() {
  const c = useColors();
  const t = useTranslations();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ ids?: string; label?: string }>();
  const { cards } = useCards();

  const idList = (params.ids ?? "").split(",").filter(Boolean);
  const sessionCards = idList
    .map((id) => cards.find((card) => card.id === id))
    .filter(Boolean) as typeof cards;

  const queueRef = useRef<QueueItem[]>([]);
  const [queueLen, setQueueLen] = useState(0);
  const [playIndex, setPlayIndex] = useState(0);
  const [playerStatus, setPlayerStatus] = useState<PlayerStatus>("loading");
  const [limitNotice, setLimitNotice] = useState(false);

  const soundRef = useRef<AudioPlayer | null>(null);
  const generationRef = useRef(0);
  const mountedRef = useRef(true);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const playerStatusRef = useRef<PlayerStatus>("loading");
  const playIndexRef = useRef(0);

  useEffect(() => { playerStatusRef.current = playerStatus; }, [playerStatus]);
  useEffect(() => { playIndexRef.current = playIndex; }, [playIndex]);

  const playItemRef = useRef<(idx: number) => Promise<void>>(async () => {});

  const clearTimer = () => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
  };

  const releaseSound = async () => {
    generationRef.current += 1;
    clearTimer();
    if (soundRef.current) {
      soundRef.current.remove();
      soundRef.current = null;
    }
  };

  useEffect(() => {
    playItemRef.current = async (idx: number) => {
      if (!mountedRef.current) return;
      const q = queueRef.current;
      if (idx >= q.length) {
        await releaseSound();
        setPlayerStatus("done");
        return;
      }
      await releaseSound();
      const generation = generationRef.current;
      setPlayIndex(idx);
      playIndexRef.current = idx;
      setPlayerStatus("playing");
      playerStatusRef.current = "playing";
      const item = q[idx];
      const allowed = await requestAudioPlay(item.url);
      if (!mountedRef.current || generation !== generationRef.current) return;
      if (allowed === "denied") {
        setLimitNotice(true);
        timerRef.current = setTimeout(() => {
          setLimitNotice(false);
          playItemRef.current(idx + 1);
        }, 2000);
        return;
      }
      try {
        await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
        if (!mountedRef.current || generation !== generationRef.current) return;
        const sound = createAudioPlayer({ uri: resolveAudioUrl(item.url) });
        soundRef.current = sound;
        let advanced = false;
        sound.addListener("playbackStatusUpdate", (s) => {
          if (soundRef.current !== sound || advanced) return;
          if (s.error) {
            console.warn("Audio session playback failed", s.error);
            advanced = true;
            timerRef.current = setTimeout(() => playItemRef.current(idx + 1), 500);
            return;
          }
          if (!s.isLoaded || !s.didJustFinish) return;
          if (playerStatusRef.current === "paused") return;
          advanced = true;
          const gapMs = s.duration > 0 ? s.duration * 1000 : 2000;
          timerRef.current = setTimeout(() => {
            playItemRef.current(playIndexRef.current + 1);
          }, gapMs);
        });
        sound.play();
      } catch (error) {
        console.warn("Audio session playback failed", error);
        if (mountedRef.current && generation === generationRef.current) {
          timerRef.current = setTimeout(() => playItemRef.current(idx + 1), 500);
        }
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
    setQueueLen(q.length);

    const timer = setTimeout(() => {
      if (q.length === 0) setPlayerStatus("done");
      else playItemRef.current(0);
    }, 300);

    return () => {
      mountedRef.current = false;
      clearTimeout(timer);
      void releaseSound();
    };
  }, []);

  const handlePauseResume = async () => {
    if (playerStatus === "playing") {
      clearTimer();
      generationRef.current += 1;
      playerStatusRef.current = "paused";
      soundRef.current?.pause();
      setPlayerStatus("paused");
    } else if (playerStatus === "paused") {
      playItemRef.current(playIndex);
    }
  };

  const handleStop = async () => {
    await releaseSound();
    router.replace("/");
  };

  const currentItem = queueRef.current[playIndex];
  const currentCardIdx = currentItem?.cardIndex ?? 0;
  const progress = queueLen > 0 ? (playIndex + 1) / queueLen : 0;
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
            {t.filesProgress(playIndex + 1, queueLen)}
          </Text>
        </View>

        <View style={[styles.cardBox, { backgroundColor: c.card, borderColor: c.border }]}>
          <Text style={[styles.cardNumText, { color: c.mutedForeground }]}>
            {t.cardProgress(currentCardIdx + 1, sessionCards.length)}
          </Text>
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
              <Icon name="pause" size={13} color={c.mutedForeground} />
              <Text style={[styles.pauseText, { color: c.mutedForeground }]}>
                {playerStatus === "loading" ? t.loadingEllipsis : t.pause}
              </Text>
            </View>
          )}
        </View>

        {limitNotice ? (
          <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: "#ff4444", textAlign: "center" }}>
            {t.audioLimit}
          </Text>
        ) : null}

        <View style={styles.controlsRow}>
          <Pressable
            onPress={handlePauseResume}
            disabled={playerStatus === "loading"}
            style={({ pressed }) => [
              styles.playBtn,
              { backgroundColor: audioColor, opacity: playerStatus === "loading" ? 0.5 : pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.94 : 1 }] },
            ]}
          >
            <Icon name={isPlaying ? "pause" : "play"} size={30} color="#fff" />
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
  cardNumText: { fontFamily: "Inter_500Medium", fontSize: 12, letterSpacing: 0.3 },
  sidePill: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999 },
  sidePillText: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  waveRow: { flexDirection: "row", alignItems: "center", gap: 5, height: 40 },
  waveBar: { width: 5, borderRadius: 3 },
  pauseBadge: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999 },
  pauseText: { fontFamily: "Inter_500Medium", fontSize: 13 },
  controlsRow: { flexDirection: "row", alignItems: "center", gap: 18 },
  playBtn: { width: 76, height: 76, borderRadius: 38, alignItems: "center", justifyContent: "center", shadowColor: "#0ea5e9", shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  stopBtn: { width: 54, height: 54, borderRadius: 27, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  deckLabel: { fontFamily: "Inter_400Regular", fontSize: 12, textAlign: "center" },
  doneWrap: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, paddingHorizontal: 24 },
  doneIcon: { width: 76, height: 76, borderRadius: 38, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  doneTitle: { fontFamily: "Inter_700Bold", fontSize: 26, letterSpacing: -0.5 },
  doneSub: { fontFamily: "Inter_400Regular", fontSize: 14, textAlign: "center" },
  doneBtn: { marginTop: 8, height: 48, paddingHorizontal: 24, borderRadius: 14, flexDirection: "row", alignItems: "center", gap: 6 },
  doneBtnText: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
});
